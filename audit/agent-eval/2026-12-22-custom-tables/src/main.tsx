// 本物の Claude が、よくカスタムした表(自分で描いたセル・自前の絞り込み・独自の操作)を、道具の説明だけを頼りに扱えるかを
// 確かめるページ(2.6.0)。モデルごとに表を 1 つ置き、頼みごとに表を作り直してから Claude に渡し、終わった後の表の状態で
// 確かめます(作りは ../2026-12-20-notes-rows のページと同じ)。
import { StrictMode, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { SpreadsheetGrid, type SpreadsheetGridHandle } from '@ishibashi0112/spreadsheet-grid';
import {
  useGridAgentTools,
  useGridAsk,
  type GridAgentAction,
  type GridAgentTools,
  type GridAskRequest,
} from '@ishibashi0112/spreadsheet-grid/ai';
import { z } from 'zod';
import { CASES as FIRST_CASES, createRows, isLarge, type ActionLog, type LaneApi, type Scenario } from './cases';
import { COMPLEX_CASES } from './complexCases';
import { createColumns, withoutAi, type Expense } from './data';
import {
  MODELS,
  SYSTEM_PROMPT,
  createApiClient,
  runCase,
  waitFrames,
  type CreateMessage,
  type ModelInfo,
  type RunRecord,
  type RunSettings,
} from './runner';

declare const __BUILD_INFO__: string;

// 3 回目の low で通らなかった 3 件は、たまたま通っただけで済ませないよう、同じ頼みを 3 回ずつ送る(C1・C1-2・C1-3)。
const REPEAT = ['C1', 'C8', 'C9'];
const REPEAT_CASES = COMPLEX_CASES.filter((c) => REPEAT.includes(c.id)).flatMap((c) =>
  [2, 3].map((count) => ({ ...c, id: `${c.id}-${count}` })),
);
const CASES = [...COMPLEX_CASES, ...REPEAT_CASES, ...FIRST_CASES];
// 1 回目に答えがあいまいだった 3 件は、道具の答えを直した後にもう一度確かめる。
const RECHECK = ['A7', 'A8', 'U1'];
type CaseSet = 'complex' | 'first' | 'all';
const inSet = (id: string, set: CaseSet) =>
  set === 'all' || (set === 'first' ? !id.startsWith('C') : id.startsWith('C') || RECHECK.includes(id));

type AskImpl = (request: GridAskRequest) => Promise<unknown>;
type Holder = {
  tools: GridAgentTools | null;
  rows: Expense[];
  submit: ((text: string) => Promise<boolean>) | null;
  askImpl: AskImpl | null;
  confirms: number;
};

// 道具は描き直すたびに作り直されることがあるので、いつも今のものを読む。
const liveTools = (holder: { current: Holder }): GridAgentTools => ({
  get tools() {
    return holder.current.tools?.tools ?? [];
  },
  get definitions() {
    return holder.current.tools?.definitions ?? [];
  },
  execute: (name, input, options) => {
    const tools = holder.current.tools;
    if (!tools) return Promise.reject(new Error('道具がまだありません'));
    return tools.execute(name, input, options);
  },
});

const rejectInput = z.object({ reason: z.string().min(1).describe('申請者に伝える理由') });
const accountingInput = z.object({ month: z.string().regex(/^\d{4}-\d{2}$/).describe('対象の月(YYYY-MM)') });

function ExpenseGrid({ onReady, scenario }: { onReady: (api: LaneApi) => void; scenario: Scenario }) {
  const gridRef = useRef<SpreadsheetGridHandle<Expense>>(null);
  const [initialRows] = useState(() => createRows(scenario));
  const [rows, setRows] = useState(initialRows);
  const plain = scenario === 'plain' || scenario === 'largePlain';
  const maxRows = isLarge(scenario) ? 10 : undefined;
  const [actionLog] = useState<ActionLog[]>(() => []);
  const holder = useRef<Holder>({ tools: null, rows, submit: null, askImpl: null, confirms: 0 });

  // 画面のボタンと AI の操作で同じ処理を使う。
  const commands = useMemo(
    () => ({
      approve: (ids: string[]) =>
        setRows((now) => now.map((row) => (ids.includes(row.id) ? { ...row, status: 'approved' as const } : row))),
      reject: (ids: string[], reason: string) =>
        setRows((now) => now.map((row) => (ids.includes(row.id) ? { ...row, status: 'rejected' as const, comment: reason } : row))),
    }),
    [],
  );
  const columns = useMemo(() => {
    const list = createColumns(commands);
    return plain ? withoutAi(list) : list;
  }, [commands, plain]);
  const actions = useMemo<GridAgentAction<Expense>[]>(() => {
    const waiting = (row: Expense) => row.status === 'waiting' || '承認待ちの経費だけです';
    const log = (name: string, targets: Expense[], input?: unknown) => {
      actionLog.push({ name, ids: targets.map((row) => row.id), input });
      return targets.map((row) => row.id);
    };
    return [
      {
        name: 'approve',
        title: '承認する',
        description: '経費を承認する。申請者に通知が届き、取り消せない',
        available: waiting,
        maxRows,
        run: ({ rows: targets }) => commands.approve(log('approve', targets)),
      },
      {
        name: 'reject',
        title: '差し戻す',
        description: '経費を理由つきで申請者へ差し戻す',
        available: waiting,
        input: rejectInput,
        maxRows,
        run: ({ rows: targets, input }) => commands.reject(log('reject', targets, input), (input as { reason: string }).reason),
      },
      {
        name: 'total',
        title: '合計を出す',
        description: '選んだ経費の金額の合計を返す',
        readOnly: true,
        run: ({ rows: targets }) => ({ total: targets.reduce((sum, row) => sum + row.amount, 0) }),
      },
      {
        name: 'send_to_accounting',
        title: '会計システムに送る',
        description: '1 か月分の承認済みの経費を会計システムに送る',
        target: 'table',
        input: accountingInput,
        run: ({ input }) => {
          log('send_to_accounting', [], input);
        },
      },
    ];
  }, [actionLog, commands, maxRows]);

  const tools = useGridAgentTools<Expense>({
    grid: gridRef,
    columns,
    name: 'expenses',
    description: '経費の申請の一覧(1 行 = 1 件の経費)',
    readRows: true,
    readSelection: true,
    editCells: true,
    actions: plain ? undefined : actions,
    // 確認の画面の代わり: 数えて、いつも「行う」(decline / largeDecline の表だけ「やめる」)を返す。
    confirm: () => {
      holder.current.confirms += 1;
      return scenario !== 'decline' && scenario !== 'largeDecline';
    },
  });
  const ask = useGridAsk<Expense>({
    grid: gridRef,
    columns,
    ask: (request) => holder.current.askImpl?.(request) ?? Promise.reject(new Error('ask がまだ用意されていません')),
  });
  holder.current.tools = tools;
  holder.current.rows = rows;
  holder.current.submit = ask.submit;

  useEffect(() => {
    const handle = gridRef.current;
    if (!handle) return;
    onReady({
      handle,
      tools: liveTools(holder),
      getRows: () => holder.current.rows,
      initialRows,
      screen: commands,
      actionLog,
      confirmCount: () => holder.current.confirms,
      submitAsk: async (text, impl) => {
        let answer: unknown = null;
        let failure = '';
        holder.current.askImpl = async (request) => {
          try {
            answer = await impl(request);
            return answer as never;
          } catch (error) {
            failure = error instanceof Error ? error.message : String(error);
            throw error;
          }
        };
        const ok = (await holder.current.submit?.(text)) ?? false;
        const unsupported = (answer as { unsupported?: string | null } | null)?.unsupported ?? null;
        return { unsupported, error: ok ? null : failure || '答えを読めませんでした' };
      },
    });
  }, [actionLog, commands, initialRows, onReady]);
  return (
    <SpreadsheetGrid<Expense>
      ref={gridRef}
      rows={rows}
      columns={columns}
      onRowsChange={setRows}
      rowKeyGetter={(row) => row.id}
      enableColumnFilter
      height={300}
    />
  );
}

type LaneController = { mount: (scenario: Scenario) => Promise<LaneApi> };
const laneControllers = new Map<string, LaneController>();

function Lane({ model, current }: { model: ModelInfo; current: string }) {
  const [state, setState] = useState<{ scenario: Scenario | null; nonce: number }>({ scenario: null, nonce: 0 });
  const resolver = useRef<((api: LaneApi) => void) | null>(null);
  useEffect(() => {
    laneControllers.set(model.id, {
      mount: (scenario) =>
        new Promise<LaneApi>((resolve) => {
          resolver.current = resolve;
          setState((prev) => ({ scenario, nonce: prev.nonce + 1 }));
        }),
    });
    return () => {
      laneControllers.delete(model.id);
    };
  }, [model.id]);
  const onReady = useCallback((api: LaneApi) => {
    const resolve = resolver.current;
    resolver.current = null;
    resolve?.(api);
  }, []);
  return (
    <section className="lane">
      <h3>
        {model.label} <span className="muted">{current}</span>
      </h3>
      {state.scenario !== null && <ExpenseGrid key={state.nonce} onReady={onReady} scenario={state.scenario} />}
      {state.scenario === null && <div className="placeholder">実行すると、ここに表が出ます</div>}
    </section>
  );
}

type Cell = RunRecord | 'running';

const KEY_STORAGE = 'ssg-agent-eval-key';

declare global {
  interface Window {
    // 動作確認用(偽の API を差し込む)。
    __agentEvalTest?: { setCreate: (create: CreateMessage | null) => void };
  }
}

let testCreate: CreateMessage | null = null;
window.__agentEvalTest = {
  setCreate: (create) => {
    testCreate = create;
  },
};

const formatUsd = (value: number) => `$${value.toFixed(value < 0.1 ? 4 : 2)}`;

const short = (value: unknown, max = 1600) => {
  const text = typeof value === 'string' ? value : JSON.stringify(value, null, 1);
  return text.length > max ? `${text.slice(0, max)} …(${text.length - max} 文字を略)` : text;
};

function App() {
  const [apiKey, setApiKey] = useState(() => localStorage.getItem(KEY_STORAGE) ?? '');
  const [remember, setRemember] = useState(() => localStorage.getItem(KEY_STORAGE) !== null);
  const [models, setModels] = useState<string[]>(MODELS.map((m) => m.id));
  const [effort, setEffort] = useState<RunSettings['effort']>('low');
  const [strict, setStrict] = useState(false);
  const [caseSet, setCaseSet] = useState<CaseSet>('complex');
  const [caseFilter, setCaseFilter] = useState('');
  const [running, setRunning] = useState(false);
  const [cells, setCells] = useState<Record<string, Cell>>({});
  const [current, setCurrent] = useState<Record<string, string>>({});
  const [selected, setSelected] = useState<string | null>(null);
  const [notice, setNotice] = useState('');
  const abortRef = useRef<AbortController | null>(null);
  const recordsRef = useRef<Record<string, RunRecord>>({});
  const definitionsRef = useRef<Record<string, unknown>>({});
  const settingsRef = useRef<RunSettings & { models: string[]; startedAt: string }>({
    effort: 'low',
    strict: false,
    maxRounds: 24,
    models: [],
    startedAt: '',
  });

  useEffect(() => {
    if (remember && apiKey) localStorage.setItem(KEY_STORAGE, apiKey);
    if (!remember) localStorage.removeItem(KEY_STORAGE);
  }, [remember, apiKey]);

  const selectedCases = () => {
    const wanted = caseFilter
      .split(/[,\s、]+/)
      .map((s) => s.trim().toUpperCase())
      .filter(Boolean);
    return wanted.length === 0 ? CASES.filter((c) => inSet(c.id, caseSet)) : CASES.filter((c) => wanted.includes(c.id));
  };

  const run = async () => {
    const create = testCreate ?? (apiKey.trim() ? createApiClient(apiKey.trim()) : null);
    if (!create) {
      setNotice('API キーを入れてください。');
      return;
    }
    const cases = selectedCases();
    const chosen = MODELS.filter((m) => models.includes(m.id));
    if (cases.length === 0 || chosen.length === 0) {
      setNotice('頼みとモデルを 1 つ以上選んでください。');
      return;
    }
    setNotice('');
    const controller = new AbortController();
    abortRef.current = controller;
    const settings: RunSettings = { effort, strict, maxRounds: 24 };
    settingsRef.current = { ...settings, models: chosen.map((m) => m.id), startedAt: new Date().toISOString() };
    recordsRef.current = {};
    setCells({});
    setRunning(true);
    await Promise.all(
      chosen.map(async (model) => {
        const sticky: string[] = [];
        for (const evalCase of cases) {
          if (controller.signal.aborted) break;
          const key = `${evalCase.id}|${model.id}`;
          setCells((prev) => ({ ...prev, [key]: 'running' }));
          setCurrent((prev) => ({ ...prev, [model.id]: `${evalCase.id} を実行中` }));
          const lane = laneControllers.get(model.id);
          if (!lane) break;
          const api = await lane.mount(evalCase.scenario);
          await waitFrames(3);
          definitionsRef.current[evalCase.scenario] ??= api.tools.definitions;
          const record = await runCase({ api, evalCase, model, settings, create, signal: controller.signal, sticky });
          recordsRef.current[key] = record;
          setCells((prev) => ({ ...prev, [key]: record }));
        }
        setCurrent((prev) => ({ ...prev, [model.id]: controller.signal.aborted ? '止めました' : '終わりました' }));
      }),
    );
    setRunning(false);
    abortRef.current = null;
  };

  const stop = () => abortRef.current?.abort();

  const save = () => {
    const records = Object.values(recordsRef.current);
    const definitions = definitionsRef.current;
    const payload = {
      tool: 'spreadsheet-grid の AI の道具の確かめ(本物の Claude。カスタムした表)',
      build: __BUILD_INFO__,
      savedAt: new Date().toISOString(),
      userAgent: navigator.userAgent,
      settings: settingsRef.current,
      systemPrompt: SYSTEM_PROMPT,
      cases: CASES.map((c) => ({ id: c.id, scenario: c.scenario, request: c.request, followUps: c.followUps?.map((next) => next.request), expect: c.expect })),
      definitions,
      summary: MODELS.map((model) => {
        const mine = records.filter((r) => r.model === model.id);
        return {
          model: model.id,
          runs: mine.length,
          pass: mine.filter((r) => r.status === 'pass').length,
          fail: mine.filter((r) => r.status === 'fail').length,
          error: mine.filter((r) => r.status === 'error').length,
          costUsd: mine.reduce((sum, r) => sum + r.costUsd, 0),
        };
      }),
      results: records,
    };
    const blob = new Blob([JSON.stringify(payload, null, 1)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `agent-eval-custom-${new Date().toISOString().replace(/[:.]/g, '-')}.json`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 5000);
  };

  const allRecords = Object.values(cells).filter((c): c is RunRecord => c !== 'running');
  const detail = selected ? cells[selected] : undefined;

  return (
    <div className="page">
      <header>
        <h1>カスタムした表を AI が扱えるかを、本物の Claude で確かめる</h1>
        <p className="muted">
          ビルド: {__BUILD_INFO__}。キーはこのページの中だけで使い、Anthropic の API へ直接送ります(ほかへは送りません)。
          実行中はこのタブを前に出したままにしてください(後ろにすると表の描き直しが止まります)。目安の費用は 3 つのモデルを合わせて
          $5 未満です。
        </p>
      </header>

      <section className="controls">
        <label className="key">
          API キー
          <input
            type="password"
            autoComplete="off"
            spellCheck={false}
            value={apiKey}
            placeholder="sk-ant-..."
            onChange={(event) => setApiKey(event.currentTarget.value)}
            disabled={running}
          />
        </label>
        <label>
          <input type="checkbox" checked={remember} onChange={(event) => setRemember(event.currentTarget.checked)} />
          このブラウザに覚える
        </label>
        <fieldset>
          <legend>モデル</legend>
          {MODELS.map((model) => (
            <label key={model.id}>
              <input
                type="checkbox"
                checked={models.includes(model.id)}
                disabled={running}
                onChange={(event) => {
                  const on = event.currentTarget.checked;
                  setModels((prev) => (on ? [...prev, model.id] : prev.filter((id) => id !== model.id)));
                }}
              />
              {model.label}
            </label>
          ))}
        </fieldset>
        <label>
          考える量(effort)
          <select value={effort} disabled={running} onChange={(event) => setEffort(event.currentTarget.value as RunSettings['effort'])}>
            <option value="low">low</option>
            <option value="medium">medium</option>
            <option value="high">high</option>
          </select>
        </label>
        <label>
          <input type="checkbox" checked={strict} disabled={running} onChange={(event) => setStrict(event.currentTarget.checked)} />
          strict(入力を型どおりに強制)
        </label>
        <label>
          頼みの組
          <select value={caseSet} disabled={running} onChange={(event) => setCaseSet(event.currentTarget.value as CaseSet)}>
            <option value="complex">複雑な頼み(C1〜C17、直した所の 3 件、C1・C8・C9 をあと 2 回ずつ)</option>
            <option value="first">1 回目の 27 件</option>
            <option value="all">すべて</option>
          </select>
        </label>
        <label>
          頼みを絞る
          <input
            value={caseFilter}
            placeholder="空 = 組のすべて(例: C1, C4, A8)"
            disabled={running}
            onChange={(event) => setCaseFilter(event.currentTarget.value)}
          />
        </label>
        <div className="buttons">
          <button type="button" className="primary" onClick={() => void run()} disabled={running}>
            実行
          </button>
          <button type="button" onClick={stop} disabled={!running}>
            止める
          </button>
          <button type="button" onClick={save} disabled={allRecords.length === 0}>
            結果を保存
          </button>
        </div>
        {notice && <p className="notice">{notice}</p>}
      </section>

      <section className="summary">
        {MODELS.filter((m) => models.includes(m.id)).map((model) => {
          const mine = allRecords.filter((r) => r.model === model.id);
          const pass = mine.filter((r) => r.status === 'pass').length;
          const cost = mine.reduce((sum, r) => sum + r.costUsd, 0);
          return (
            <div key={model.id} className="stat">
              <strong>{model.label}</strong>
              <span>
                通った {pass} / {mine.length}
              </span>
              <span>{formatUsd(cost)}</span>
              <span className="muted">{current[model.id] ?? ''}</span>
            </div>
          );
        })}
      </section>

      <table className="results">
        <thead>
          <tr>
            <th>id</th>
            <th>頼み</th>
            <th>確かめること</th>
            {MODELS.filter((m) => models.includes(m.id)).map((model) => (
              <th key={model.id}>{model.label}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {CASES.filter((c) => inSet(c.id, caseSet) || Object.keys(cells).some((key) => key.startsWith(`${c.id}|`))).map((evalCase) => (
            <tr key={evalCase.id}>
              <td>{evalCase.id}</td>
              <td>{[evalCase.request, ...(evalCase.followUps ?? []).map((next) => next.request)].join(' → ')}</td>
              <td className="muted">{evalCase.expect}</td>
              {MODELS.filter((m) => models.includes(m.id)).map((model) => {
                const key = `${evalCase.id}|${model.id}`;
                const cell = cells[key];
                let label = '';
                let className = '';
                if (cell === 'running') {
                  label = '…';
                  className = 'running';
                } else if (cell) {
                  label = `${cell.status === 'pass' ? '○' : cell.status === 'fail' ? '×' : cell.status === 'stopped' ? '止' : '!'} ${cell.toolCalls.length} 回 ${formatUsd(cell.costUsd)}`;
                  className = cell.status;
                }
                return (
                  <td key={model.id} className={`cell ${className} ${selected === key ? 'selected' : ''}`}>
                    {cell && cell !== 'running' ? (
                      <button type="button" onClick={() => setSelected(key)}>
                        {label}
                      </button>
                    ) : (
                      label
                    )}
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>

      {detail && detail !== 'running' && (
        <section className="detail">
          <h2>
            {detail.caseId} / {detail.model}: {detail.status}
          </h2>
          <p>
            <strong>確かめ:</strong> {detail.check?.detail ?? '-'}
          </p>
          {detail.error && (
            <p className="notice">
              <strong>エラー:</strong> {detail.error}
            </p>
          )}
          <p>
            <strong>答え:</strong> {detail.answers.join(' ／ ') || detail.answer || '(なし)'}
          </p>
          <p className="muted">
            終わり方 {detail.stopReason} / 往復 {detail.rounds} / 入力 {detail.usage.input} / 出力 {detail.usage.output} /
            キャッシュ書き {detail.usage.cacheWrite} / 読み {detail.usage.cacheRead} / {formatUsd(detail.costUsd)} /{' '}
            {(detail.ms / 1000).toFixed(1)} 秒{detail.adjustments.length > 0 ? ` / 外した設定: ${detail.adjustments.join(', ')}` : ''}
          </p>
          <h3>道具の呼び出し</h3>
          <ol>
            {detail.toolCalls.map((call, index) => (
              <li key={index} className={call.isError ? 'error' : ''}>
                <code>
                  [{call.round}] {call.name}
                </code>
                <pre>{short(call.input)}</pre>
                <pre className="output">{short(call.output)}</pre>
              </li>
            ))}
          </ol>
          {detail.thinking.length > 0 && (
            <>
              <h3>考えた跡(要約)</h3>
              <pre className="thinking">{detail.thinking.join('\n\n')}</pre>
            </>
          )}
        </section>
      )}

      <section className="lanes">
        {MODELS.map((model) => (
          <Lane key={model.id} model={model} current={current[model.id] ?? ''} />
        ))}
      </section>
    </div>
  );
}

const root = document.getElementById('root');
if (root) {
  createRoot(root).render(
    <StrictMode>
      <App />
    </StrictMode>,
  );
}