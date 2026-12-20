// ことばで絞り込み(GridAskBar)の ask を、ガイド guides/ai-filter の「サーバー側」(Claude のタブ)と同じ形で本物の Claude に送る。
// 公式の SDK(@anthropic-ai/sdk)をページに束ねて、利用者のキーでブラウザから直接呼びます(キーはページの中だけ)。
// 道具の呼び出しのページ(../2026-12-20-notes-rows/src/runner.ts)からモデルの表・費用・待ち方を写した。
import Anthropic from '@anthropic-ai/sdk';
import type { Message, MessageCreateParamsNonStreaming } from '@anthropic-ai/sdk/resources/messages';
import type { GridAskRequest } from '@ishibashi0112/spreadsheet-grid/ai';

export type ModelInfo = {
  id: string;
  label: string;
  // 100 万トークンあたりのドル(入力 / 出力 / キャッシュへの書き込み 5 分 / キャッシュから読む)。
  price: { input: number; output: number; cacheWrite: number; cacheRead: number };
};

// ガイドの例は Haiku 5.5。ほかの 2 つでも同じに使えるかを見る。
export const MODELS: ModelInfo[] = [
  { id: 'claude-haiku-5-5', label: 'Haiku 5.5', price: { input: 0.1, output: 0.5, cacheWrite: 0.125, cacheRead: 0.01 } },
  { id: 'claude-sonnet-5-5', label: 'Sonnet 5.5', price: { input: 2, output: 10, cacheWrite: 2.5, cacheRead: 0.1 } },
  { id: 'claude-opus-5-5', label: 'Opus 5.5', price: { input: 4, output: 20, cacheWrite: 5, cacheRead: 0.2 } },
];

export type Effort = 'low' | 'medium' | 'high';

export type Usage = {
  input: number;
  output: number;
  cacheWrite: number;
  cacheRead: number;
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

export const costOf = (usage: Usage, model: ModelInfo) =>
  (usage.input * model.price.input +
    usage.output * model.price.output +
    usage.cacheWrite * model.price.cacheWrite +
    usage.cacheRead * model.price.cacheRead) /
  1_000_000;

export const errorText = (error: unknown) => {
  if (error instanceof Anthropic.APIError) return `${error.status ?? ''} ${error.message}`.trim();
  if (error instanceof Error) return error.message;
  return String(error);
};

/** 1 回の ask(バーが呼んだ 1 回)の記録。 */
export type AskCall = {
  prompt: string;
  // 答えの文字列(ガイドの例と同じく text の塊。無ければ null)。
  raw: string | null;
  stopReason: string;
  thinking: string[];
  usage: Usage;
  ms: number;
  error: string | null;
  // 400 を受けて外した設定(effort)。
  adjustments: string[];
};

export type AskArgs = {
  request: GridAskRequest;
  model: ModelInfo;
  effort: Effort;
  create: CreateMessage;
  signal: AbortSignal;
  // 設定を外したら、同じモデルの次の頼みにも引き継ぐ(何度も 400 を受けないように)。
  sticky: string[];
};

// ガイドのサーバーの例と同じ中身で送る(model と effort だけをページで選ぶ)。
export const askClaude = async ({ request, model, effort, create, signal, sticky }: AskArgs): Promise<AskCall> => {
  const started = performance.now();
  const call: AskCall = {
    prompt: request.prompt,
    raw: null,
    stopReason: '',
    thinking: [],
    usage: { input: 0, output: 0, cacheWrite: 0, cacheRead: 0 },
    ms: 0,
    error: null,
    adjustments: [...sticky],
  };
  for (let attempt = 0; attempt < 2; attempt += 1) {
    const params: MessageCreateParamsNonStreaming = {
      model: model.id,
      max_tokens: 4096,
      system: request.system,
      messages: [{ role: 'user', content: request.prompt }],
      output_config: call.adjustments.includes('effort')
        ? { format: { type: 'json_schema', schema: request.schema } }
        : { effort, format: { type: 'json_schema', schema: request.schema } },
    };
    try {
      const message = await create(params, signal);
      call.usage.input += message.usage.input_tokens;
      call.usage.output += message.usage.output_tokens;
      call.usage.cacheWrite += message.usage.cache_creation_input_tokens ?? 0;
      call.usage.cacheRead += message.usage.cache_read_input_tokens ?? 0;
      call.stopReason = message.stop_reason ?? '';
      for (const block of message.content) {
        if (block.type === 'thinking' && block.thinking) call.thinking.push(block.thinking);
      }
      const text = message.content.find((block) => block.type === 'text');
      call.raw = text && text.type === 'text' ? text.text : null;
      call.ms = Math.round(performance.now() - started);
      return call;
    } catch (error) {
      const message = errorText(error);
      const lower = message.toLowerCase();
      if (
        error instanceof Anthropic.BadRequestError &&
        lower.includes('effort') &&
        !call.adjustments.includes('effort')
      ) {
        call.adjustments.push('effort');
        sticky.push('effort');
        continue;
      }
      call.error = message;
      call.ms = Math.round(performance.now() - started);
      throw Object.assign(new Error(message), { call });
    }
  }
  call.ms = Math.round(performance.now() - started);
  return call;
};