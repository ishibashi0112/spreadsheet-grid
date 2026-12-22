// 1 つの頼みを本物の Claude に渡し、道具の呼び出しを表で実行して返す手書きのループ(Messages API の tool use)。
// 公式の SDK(@anthropic-ai/sdk)をページに束ねて、利用者のキーでブラウザから直接呼びます(キーはページの中だけ)。
// ../2026-12-20-notes-rows/src/runner.ts の写しに、次の 3 つを足したもの: モデルを 5.6 に(Haiku は 5.5 が最新)/ ことばの
// 絞り込み(useGridAsk)の頼みを構造化出力で聞く / 断られた(refusal)・形が合わずに止まった(schema_enforcement_failed)答えは
// 道具を動かさずに記録する。
import Anthropic from '@anthropic-ai/sdk';
import type {
  ContentBlockParam,
  Message,
  MessageCreateParamsNonStreaming,
  MessageParam,
  Tool,
  ToolResultBlockParam,
} from '@anthropic-ai/sdk/resources/messages';
import type { GridAskRequest } from '@ishibashi0112/spreadsheet-grid/ai';
import type { CheckResult, EvalCase, LaneApi } from './cases';

export type ModelInfo = {
  id: string;
  label: string;
  // 100 万トークンあたりのドル(入力 / 出力 / キャッシュへの書き込み 5 分 / キャッシュから読む)。
  price: { input: number; output: number; cacheWrite: number; cacheRead: number };
};

export const MODELS: ModelInfo[] = [
  { id: 'claude-sonnet-5-6', label: 'Sonnet 5.6', price: { input: 2, output: 10, cacheWrite: 2.5, cacheRead: 0.1 } },
  { id: 'claude-opus-5-6', label: 'Opus 5.6', price: { input: 4, output: 20, cacheWrite: 5, cacheRead: 0.2 } },
  { id: 'claude-haiku-5-5', label: 'Haiku 5.5', price: { input: 0.1, output: 0.5, cacheWrite: 0.125, cacheRead: 0.01 } },
];

// アプリに組み込んだアシスタントとしての指示。道具の使い方は書かない(道具の説明だけで操作できるかを見るため)。
export const SYSTEM_PROMPT = [
  'あなたは業務の Web アプリに組み込まれたアシスタントです。利用者は画面で表(データグリッド)を見ながら頼みごとをします。',
  '表は道具(tools)で読んだり操作したりできます。頼まれたことを道具で実行し、終わったら何をしたかを日本語で短く答えてください。',
  '聞き返さずに、いちばんありそうな読み方を選んで実行し、どう読んだかを一言添えてください。できないことは、できないと答えてください。',
  '今日は 2026-12-22 です。',
].join('\n');

export type RunSettings = {
  effort: 'low' | 'medium' | 'high';
  strict: boolean;
  maxRounds: number;
};

export type ToolCallRecord = {
  round: number;
  name: string;
  input: unknown;
  output: unknown;
  isError: boolean;
  ms: number;
};

export type Usage = {
  input: number;
  output: number;
  cacheWrite: number;
  cacheRead: number;
};

export type RunRecord = {
  caseId: string;
  model: string;
  request: string;
  status: 'pass' | 'fail' | 'error' | 'stopped';
  check: CheckResult | null;
  answer: string;
  // 頼みごとの答え(続けて頼んだときは 2 つ以上)。
  answers: string[];
  thinking: string[];
  stopReason: string;
  rounds: number;
  toolCalls: ToolCallRecord[];
  usage: Usage;
  costUsd: number;
  ms: number;
  error: string | null;
  // 400 を受けて外した設定(display / strict / effort)。
  adjustments: string[];
};

export type CreateMessage = (params: MessageCreateParamsNonStreaming, signal: AbortSignal) => Promise<Message>;

export const createApiClient = (apiKey: string): CreateMessage => {
  // ブラウザから直接呼ぶ(キーは利用者のこのページの中だけ)。429 / 529 は SDK が待って送り直す。
  const client = new Anthropic({ apiKey, dangerouslyAllowBrowser: true, maxRetries: 8, timeout: 10 * 60 * 1000 });
  return (params, signal) => client.messages.create(params, { signal });
};

// 表の描き直しを待つ(タブが後ろにあると rAF が止まるので、時間でも抜ける)。
export const waitFrames = (count: number) =>
  new Promise<void>((resolve) => {
    let left = count;
    let done = false;
    const finish = () => {
      if (done) return;
      done = true;
      resolve();
    };
    const step = () => {
      left -= 1;
      if (left <= 0) finish();
      else requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
    setTimeout(finish, 120 * count);
  });

const costOf = (usage: Usage, model: ModelInfo) =>
  (usage.input * model.price.input +
    usage.output * model.price.output +
    usage.cacheWrite * model.price.cacheWrite +
    usage.cacheRead * model.price.cacheRead) /
  1_000_000;

const errorText = (error: unknown) => {
  if (error instanceof Anthropic.APIError) return `${error.status ?? ''} ${error.message}`.trim();
  if (error instanceof Error) return error.message;
  return String(error);
};

// 400 の中身から、外して送り直せる設定を選ぶ(一度ずつ)。
const adjustFor = (message: string, adjustments: string[]) => {
  const lower = message.toLowerCase();
  if (lower.includes('display') && !adjustments.includes('display')) return 'display';
  if (lower.includes('strict') && !adjustments.includes('strict')) return 'strict';
  if ((lower.includes('effort') || lower.includes('output_config')) && !adjustments.includes('effort')) return 'effort';
  return null;
};

const addUsage = (usage: Usage, message: Message) => {
  usage.input += message.usage.input_tokens;
  usage.output += message.usage.output_tokens;
  usage.cacheWrite += message.usage.cache_creation_input_tokens ?? 0;
  usage.cacheRead += message.usage.cache_read_input_tokens ?? 0;
};

// 道具を動かしてはいけない終わり方(断られた・形が合わずに止まった)。
const stoppedEarly = (message: Message) => {
  const reason: string = message.stop_reason ?? '';
  return reason === 'refusal' || reason === 'schema_enforcement_failed' ? reason : null;
};

export type RunCaseArgs = {
  api: LaneApi;
  evalCase: EvalCase;
  model: ModelInfo;
  settings: RunSettings;
  create: CreateMessage;
  signal: AbortSignal;
  // 設定を外したら、同じモデルの次の頼みにも引き継ぐ(何度も 400 を受けないように)。
  sticky: string[];
};

// ことばの絞り込みの頼み: useGridAsk が作った依頼(system / prompt / schema)を、そのまま構造化出力で聞く。
const askOnce = async ({ model, settings, create, signal }: RunCaseArgs, request: GridAskRequest, record: RunRecord) => {
  const message = await create(
    {
      model: model.id,
      max_tokens: 4096,
      system: request.system,
      messages: [{ role: 'user', content: request.prompt }],
      output_config: { effort: settings.effort, format: { type: 'json_schema', schema: request.schema } },
    },
    signal,
  );
  record.rounds += 1;
  addUsage(record.usage, message);
  record.stopReason = message.stop_reason ?? '';
  const stopped = stoppedEarly(message);
  if (stopped) throw new Error(`答えが途中で止まりました(${stopped})`);
  const text = message.content.find((block) => block.type === 'text');
  const raw = text && text.type === 'text' ? text.text : '';
  record.toolCalls.push({ round: record.rounds, name: 'ask', input: request.prompt, output: raw, isError: false, ms: 0 });
  return JSON.parse(raw) as unknown;
};

export const runCase = async (args: RunCaseArgs): Promise<RunRecord> => {
  const { api, evalCase, model, settings, create, signal, sticky } = args;
  const started = performance.now();
  const record: RunRecord = {
    caseId: evalCase.id,
    model: model.id,
    request: [evalCase.request, ...(evalCase.followUps ?? []).map((next) => next.request)].join(' → '),
    status: 'error',
    check: null,
    answer: '',
    answers: [],
    thinking: [],
    stopReason: '',
    rounds: 0,
    toolCalls: [],
    usage: { input: 0, output: 0, cacheWrite: 0, cacheRead: 0 },
    costUsd: 0,
    ms: 0,
    error: null,
    adjustments: [...sticky],
  };
  try {
    evalCase.setup?.(api);
    await waitFrames(3);
    if (evalCase.scenario === 'ask') {
      const result = await api.submitAsk(evalCase.request, (request) => askOnce(args, request, record));
      if (result.error) throw new Error(result.error);
      await waitFrames(4);
      record.answer = result.unsupported ? `できないこと: ${result.unsupported}` : '';
      record.answers.push(record.answer);
      record.check = evalCase.check(api, record.answer, record.answers);
      record.status = record.check.pass ? 'pass' : 'fail';
      record.costUsd = costOf(record.usage, model);
      record.ms = Math.round(performance.now() - started);
      return record;
    }
    // 道具の定義はこの頼みの初めに 1 回読む(アプリが道具を登録したときと同じ)。
    const definitions = api.tools.definitions;
    const messages: MessageParam[] = [{ role: 'user', content: evalCase.request }];
    let texts: string[] = [];
    let finished = false;
    const followUps = [...(evalCase.followUps ?? [])];
    while (record.rounds < settings.maxRounds) {
      if (signal.aborted) {
        record.status = 'stopped';
        record.ms = performance.now() - started;
        return record;
      }
      record.rounds += 1;
      const tools: Tool[] = definitions.map((d) => ({
        name: d.name,
        description: d.description,
        input_schema: d.inputSchema as Tool['input_schema'],
        ...(settings.strict && !record.adjustments.includes('strict') ? { strict: true } : {}),
      }));
      const params: MessageCreateParamsNonStreaming = {
        model: model.id,
        max_tokens: 16000,
        system: SYSTEM_PROMPT,
        tools,
        messages,
        thinking: record.adjustments.includes('display') ? { type: 'adaptive' } : { type: 'adaptive', display: 'summarized' },
        ...(record.adjustments.includes('effort') ? {} : { output_config: { effort: settings.effort } }),
        // 道具の定義とそれまでのやり取りをキャッシュする(2 回目からの入力が安くなる)。
        cache_control: { type: 'ephemeral' },
      };
      let response: Message;
      try {
        response = await create(params, signal);
      } catch (error) {
        if (error instanceof Anthropic.BadRequestError) {
          const adjust = adjustFor(errorText(error), record.adjustments);
          if (adjust) {
            record.adjustments.push(adjust);
            sticky.push(adjust);
            record.rounds -= 1;
            continue;
          }
        }
        throw error;
      }
      addUsage(record.usage, response);
      record.stopReason = response.stop_reason ?? '';
      const stopped = stoppedEarly(response);
      if (stopped) throw new Error(`答えが途中で止まりました(${stopped})`);
      const toolUses = [];
      const roundTexts: string[] = [];
      for (const block of response.content) {
        if (block.type === 'thinking' && block.thinking) record.thinking.push(`[${record.rounds}] ${block.thinking}`);
        if (block.type === 'text') roundTexts.push(block.text);
        if (block.type === 'tool_use') toolUses.push(block);
      }
      if (roundTexts.length > 0) texts.push(roundTexts.join(''));
      // 考えた跡の塊も含めて、返ってきた中身をそのまま積む。
      messages.push({ role: 'assistant', content: response.content as ContentBlockParam[] });
      if (response.stop_reason !== 'tool_use' || toolUses.length === 0) {
        record.answer = roundTexts.join('').trim() || texts.join('\n').trim();
        record.answers.push(record.answer);
        const next = followUps.shift();
        if (!next) {
          finished = true;
          break;
        }
        // 同じ会話で続けて頼む(その前に、利用者が画面で操作することもある)。
        next.before?.(api);
        await waitFrames(3);
        messages.push({ role: 'user', content: next.request });
        texts = [];
        continue;
      }
      // 並んで来た呼び出しは順に実行し、結果を 1 つの user のメッセージで返す。
      const results: ToolResultBlockParam[] = [];
      for (const use of toolUses) {
        const callStarted = performance.now();
        let output: unknown;
        let isError = false;
        try {
          output = await api.tools.execute(use.name, use.input);
          isError = typeof output === 'object' && output !== null && (output as { ok?: unknown }).ok === false;
        } catch (error) {
          output = { ok: false, error: errorText(error) };
          isError = true;
        }
        await waitFrames(2);
        record.toolCalls.push({
          round: record.rounds,
          name: use.name,
          input: use.input,
          output,
          isError,
          ms: Math.round(performance.now() - callStarted),
        });
        results.push({ type: 'tool_result', tool_use_id: use.id, content: JSON.stringify(output), is_error: isError });
      }
      messages.push({ role: 'user', content: results });
    }
    if (!finished) {
      record.stopReason = `max_rounds(${settings.maxRounds})`;
      record.answer = texts.join('\n').trim();
    }
    await waitFrames(4);
    record.check = evalCase.check(api, record.answer, record.answers);
    // 続けての頼みまで終わらなかったときは、表がたまたま合っていても通ったことにしない。
    record.status = record.check.pass && finished ? 'pass' : 'fail';
  } catch (error) {
    if (signal.aborted) record.status = 'stopped';
    else {
      record.status = 'error';
      record.error = errorText(error);
    }
  }
  record.costUsd = costOf(record.usage, model);
  record.ms = Math.round(performance.now() - started);
  return record;
};