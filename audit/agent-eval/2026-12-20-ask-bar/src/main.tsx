// 本物の Claude で「ことばで絞り込み」(/ai の GridAskBar)を確かめるページ。モデルごとにバーと表を 1 組置き、頼みごとに
// 作り直してから、バーの入力欄に文を入れて送ります(利用者が打つのと同じ道)。バーの ask はガイド guides/ai-filter の
// 「サーバー側」(Claude のタブ)と同じ中身で Claude に聞き、バーが反映した後の表で確かめます。
import { StrictMode, useCallback, useEffect, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { SpreadsheetGrid, type GridColumn, type GridState, type SpreadsheetGridHandle } from '@ishibashi0112/spreadsheet-grid';
import {
  GridAskBar,
  gridAskSystemPrompt,
  readGridAskAnswer,
  type GridAsk,
  type GridAskRequest,
  type GridAskResult,
} from '@ishibashi0112/spreadsheet-grid/ai';
import { CASES, findShown, type BarOptions, type CheckResult, type LaneApi } from './cases';
import { COLUMNS, COLUMN_HINTS, createItems, type Item } from './data';
import {
  MODELS,
  askClaude,
  costOf,
  createApiClient,
  errorText,
  waitFrames,
  type AskCall,
  type CreateMessage,
  type Effort,
  type ModelInfo,
  type Usage,
} from './runner';

declare const __BUILD_INFO__: string;

type AskImpl = (request: GridAskRequest, signal: AbortSignal) => Promise<unknown>;

type MountedLane = {
  api: LaneApi;
  items: Item[];
  root: HTMLElement;
  setAsk: (impl: AskImpl | null) => void;
  // バーと同じ設定で答えを読む(確かめに使う)。
  read: (answer: unknown, before: GridState) => GridAskResult;
};

const askOptionsFor = (columns: GridColumn<Item>[], options: BarOptions) => ({
  columns,
  columnHints: COLUMN_HINTS,
  allowSort: options.allowSort ?? true,
  allowColumnVisibility: options.allowColumnVisibility ?? false,
});

function LaneGrid({ options, onReady }: { options: BarOptions; onReady: (lane: MountedLane) => void }) {
  const gridRef = useRef<SpreadsheetGridHandle<Item>>(null);
  const rootRef = useRef<HTMLDivElement>(null);
  const [rows] = useState(() => createItems());
  const [columns, setColumns] = useState<GridColumn<Item>[]>(COLUMNS);
  const holder = useRef({ columns });
  holder.current.columns = columns;
  const askImpl = useRef<AskImpl | null>(null);
  const ask = useCallback<GridAsk>((request, { signal }) => {
    const impl = askImpl.current;
    if (!impl) return Promise.reject(new Error('ask がまだ用意されていません'));
    return impl(request, signal);
  }, []);
  useEffect(() => {
    const handle = gridRef.current;
    const root = rootRef.current;
    if (!handle || !root) return;
    const read = (answer: unknown, before: GridState) =>
      readGridAskAnswer(answer, before, askOptionsFor(holder.current.columns, options));
    onReady({
      api: {
        handle,
        applyAnswer: (answer) => {
          const result = read(answer, handle.getState());
          if (result.ok && result.changed) handle.applyState(result.state);
        },
      },
      items: rows,
      root,
      setAsk: (impl) => {
        askImpl.current = impl;
      },
      read,
    });
  }, [onReady, options, rows]);
  return (
    <div ref={rootRef} className="ask-lane">
      <GridAskBar<Item>
        grid={gridRef}
        columns={columns}
        ask={ask}
        columnHints={COLUMN_HINTS}
        allowSort={options.allowSort ?? true}
        allowColumnVisibility={options.allowColumnVisibility ?? false}
      />
      <SpreadsheetGrid<Item>
        ref={gridRef}
        rows={rows}
        columns={columns}
        onColumnsChange={setColumns}
        rowKeyGetter={(row) => row.code}
        // 詳細フィルターを残せるか(K2)を見るため、詳細フィルターを使える表にする(バーの答えの読み方は変わらない)
        enableAdvancedFilter
        height={300}
      />
    </div>
  );
}

type LaneController = { mount: (options: BarOptions) => Promise<MountedLane> };
const laneControllers = new Map<string, LaneController>();

function Lane({ model, current }: { model: ModelInfo; current: string }) {
  const [state, setState] = useState<{ options: BarOptions | null; nonce: number }>({ options: null, nonce: 0 });
  const resolver = useRef<((lane: MountedLane) => void) | null>(null);
  useEffect(() => {
    laneControllers.set(model.id, {
      mount: (options) =>
        new Promise<MountedLane>((resolve) => {
          resolver.current = resolve;
          setState((prev) => ({ options, nonce: prev.nonce + 1 }));
        }),
    });
    return () => {
      laneControllers.delete(model.id);
    };
  }, [model.id]);
  const onReady = useCallback((lane: MountedLane) => {
    const resolve = resolver.current;
    resolver.current = null;
    resolve?.(lane);
  }, []);
  return (
    <section className="lane">
      <h3>
        {model.label} <span className="muted">{current}</span>
      </h3>
      {state.options ? (
        <LaneGrid key={state.nonce} options={state.options} onReady={onReady} />
      ) : (
        <div className="placeholder">実行すると、ここにバーと表が出ます</div>
      )}
    </section>
  );
}

// ── 1 つの頼みを実行する ──

type RunRecord = {
  caseId: string;
  model: string;
  request: string;
  // setup = 頼む前の準備が効かなかった(頼んでいない)。
  status: 'pass' | 'fail' | 'error' | 'stopped' | 'setup';
  check: CheckResult | null;
  prompt: string;
  raw: string | null;
  stopReason: string;
  thinking: string[];
  // バーが答えを読んだ結果(反映した / 変える条件が無かった / 読めなかった)。
  phase: string;
  dropped: string[];
  kept: string[];
  unsupported: string | null;
  // バーの下に出た文(反映した条件のチップ・知らせ・エラー)。
  barText: string;
  after: { filters: unknown; sort: unknown; hidden: string[]; shown: number };
  usage: Usage;
  costUsd: number;
  ms: number;
  error: string | null;
  adjustments: string[];
};

const emptyUsage = (): Usage => ({ input: 0, output: 0, cacheWrite: 0, cacheRead: 0 });

const anySignal = (signals: AbortSignal[]): AbortSignal => {
  const any = (AbortSignal as { any?: (signals: AbortSignal[]) => AbortSignal }).any;
  if (any) return any(signals);
  const controller = new AbortController();
  for (const signal of signals) {
    if (signal.aborted) controller.abort();
    else signal.addEventListener('abort', () => controller.abort(), { once: true });
  }
  return controller.signal;
};

const waitUntil = async (predicate: () => boolean, ms: number) => {
  const end = performance.now() + ms;
  while (!predicate()) {
    if (performance.now() > end) return false;
    await new Promise((resolve) => setTimeout(resolve, 50));
  }
  return true;
};

const sampleKeys = (keys: string[]) =>
  keys.length > 6 ? `${keys.slice(0, 6).join(', ')} ほか ${keys.length - 6} 件` : keys.join(', ') || 'なし';

type RunArgs = {
  lane: MountedLane;
  evalCase: (typeof CASES)[number];
  model: ModelInfo;
  effort: Effort;
  create: CreateMessage;
  signal: AbortSignal;
  sticky: string[];
};

const runCase = async ({ lane, evalCase, model, effort, create, signal, sticky }: RunArgs): Promise<RunRecord> => {
  const started = performance.now();
  const { handle } = lane.api;
  const record: RunRecord = {
    caseId: evalCase.id,
    model: model.id,
    request: evalCase.request,
    status: 'error',
    check: null,
    prompt: '',
    raw: null,
    stopReason: '',
    thinking: [],
    phase: '',
    dropped: [],
    kept: [],
    unsupported: null,
    barText: '',
    after: { filters: null, sort: null, hidden: [], shown: 0 },
    usage: emptyUsage(),
    costUsd: 0,
    ms: 0,
    error: null,
    adjustments: [...sticky],
  };
  const finish = () => {
    record.costUsd = costOf(record.usage, model);
    record.ms = Math.round(performance.now() - started);
    return record;
  };
  try {
    if (evalCase.setup) {
      evalCase.setup(lane.api);
      await waitFrames(4);
    }
    if (evalCase.setupShown) {
      const shown = findShown(handle);
      const expected = lane.items.filter(evalCase.setupShown).map((item) => item.code);
      const same = shown.length === expected.length && expected.every((key) => shown.includes(key));
      if (!same) {
        record.status = 'setup';
        record.error = `準備の後の行が合わない(期待 ${expected.length} 件: ${sampleKeys(expected)} / 実際 ${shown.length} 件: ${sampleKeys(shown)})`;
        return finish();
      }
    }
    const before = handle.getState();

    // バーの ask を、この頼みのために差し替える。
    const outcome: { called: boolean; call: AskCall | null; error: string | null } = { called: false, call: null, error: null };
    let settle: () => void = () => {};
    const settled = new Promise<void>((resolve) => {
      settle = resolve;
    });
    lane.setAsk(async (request, barSignal) => {
      outcome.called = true;
      try {
        outcome.call = await askClaude({ request, model, effort, create, signal: anySignal([barSignal, signal]), sticky });
        return outcome.call.raw;
      } catch (error) {
        outcome.call = (error as { call?: AskCall }).call ?? null;
        outcome.error = errorText(error);
        throw error;
      } finally {
        setTimeout(settle, 0);
      }
    });

    // 利用者と同じに、入力欄へ文を入れて送る。
    const input = lane.root.querySelector<HTMLInputElement>('input.ssg-ask-input');
    const form = lane.root.querySelector<HTMLFormElement>('form.ssg-ask-form');
    if (!input || !form) throw new Error('バーの入力欄が見つかりません');
    const setValue = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set;
    setValue?.call(input, evalCase.request);
    input.dispatchEvent(new Event('input', { bubbles: true }));
    await waitFrames(2);
    form.requestSubmit();
    if (!(await waitUntil(() => outcome.called, 3000))) throw new Error('バーが ask を呼ばなかった');
    await settled;
    // バーが答えを読んで反映し終わるのを待つ。
    await waitUntil(() => !lane.root.querySelector('.ssg-ask-status'), 10_000);
    await waitFrames(4);
    lane.setAsk(null);

    const finished = outcome.call;
    if (finished) {
      record.prompt = finished.prompt;
      record.raw = finished.raw;
      record.stopReason = finished.stopReason;
      record.thinking = finished.thinking;
      record.usage = finished.usage;
      record.adjustments = finished.adjustments;
    }
    record.barText = (lane.root.querySelector('.ssg-ask-output')?.textContent ?? '').trim();
    if (outcome.error !== null) {
      record.status = signal.aborted ? 'stopped' : 'error';
      record.error = outcome.error;
      return finish();
    }
    const after = handle.getState();
    const shown = findShown(handle);
    const result = lane.read(finished?.raw ?? null, before);
    record.after = {
      filters: after.filters,
      sort: after.sort,
      hidden: (after.columns ?? []).filter((c) => c.visible === false).map((c) => c.key),
      shown: shown.length,
    };
    if (result.ok) {
      record.phase = result.changed ? '反映した' : '変える条件が無かった';
      record.dropped = result.dropped;
      record.kept = result.kept ?? [];
      record.unsupported = result.unsupported;
    } else {
      record.phase = `読めなかった: ${result.message}`;
    }
    record.check = evalCase.check({ items: lane.items, before, after, shown, result });
    record.status = record.check.pass ? 'pass' : 'fail';
  } catch (error) {
    if (signal.aborted) record.status = 'stopped';
    else {
      record.status = 'error';
      record.error = errorText(error);
    }
  }
  return finish();
};

// ── ページ ──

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

const STATUS_MARK: Record<RunRecord['status'], string> = { pass: '○', fail: '×', error: '!', stopped: '止', setup: '準' };

function App() {
  const [apiKey, setApiKey] = useState(() => localStorage.getItem(KEY_STORAGE) ?? '');
  const [remember, setRemember] = useState(() => localStorage.getItem(KEY_STORAGE) !== null);
  const [models, setModels] = useState<string[]>(MODELS.map((m) => m.id));
  const [effort, setEffort] = useState<Effort>('low');
  const [caseFilter, setCaseFilter] = useState('');
  const [running, setRunning] = useState(false);
  const [cells, setCells] = useState<Record<string, Cell>>({});
  const [current, setCurrent] = useState<Record<string, string>>({});
  const [selected, setSelected] = useState<string | null>(null);
  const [notice, setNotice] = useState('');
  const abortRef = useRef<AbortController | null>(null);
  const recordsRef = useRef<Record<string, RunRecord>>({});
  const settingsRef = useRef<{ effort: Effort; models: string[]; startedAt: string }>({ effort: 'low', models: [], startedAt: '' });

  useEffect(() => {
    if (remember && apiKey) localStorage.setItem(KEY_STORAGE, apiKey);
    if (!remember) localStorage.removeItem(KEY_STORAGE);
  }, [remember, apiKey]);

  const selectedCases = () => {
    const wanted = caseFilter
      .split(/[,\s、]+/)
      .map((s) => s.trim().toUpperCase())
      .filter(Boolean);
    return wanted.length === 0 ? CASES : CASES.filter((c) => wanted.includes(c.id));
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
    settingsRef.current = { effort, models: chosen.map((m) => m.id), startedAt: new Date().toISOString() };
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
          const controllerOfLane = laneControllers.get(model.id);
          if (!controllerOfLane) break;
          const lane = await controllerOfLane.mount(evalCase.options ?? {});
          await waitFrames(3);
          const record = await runCase({ lane, evalCase, model, effort, create, signal: controller.signal, sticky });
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
    const payload = {
      tool: 'spreadsheet-grid のことばで絞り込み(GridAskBar)の確かめ(本物の Claude)',
      build: __BUILD_INFO__,
      savedAt: new Date().toISOString(),
      userAgent: navigator.userAgent,
      settings: settingsRef.current,
      systemPrompt: gridAskSystemPrompt,
      cases: CASES.map((c) => ({ id: c.id, request: c.request, expect: c.expect, options: c.options ?? {} })),
      summary: MODELS.map((model) => {
        const mine = records.filter((r) => r.model === model.id);
        return {
          model: model.id,
          runs: mine.length,
          pass: mine.filter((r) => r.status === 'pass').length,
          fail: mine.filter((r) => r.status === 'fail').length,
          error: mine.filter((r) => r.status === 'error').length,
          setup: mine.filter((r) => r.status === 'setup').length,
          costUsd: mine.reduce((sum, r) => sum + r.costUsd, 0),
        };
      }),
      results: records,
    };
    const blob = new Blob([JSON.stringify(payload, null, 1)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `ask-eval-${new Date().toISOString().replace(/[:.]/g, '-')}.json`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 5000);
  };

  const allRecords = Object.values(cells).filter((c): c is RunRecord => c !== 'running');
  const detail = selected ? cells[selected] : undefined;
  const shownModels = MODELS.filter((m) => models.includes(m.id));

  return (
    <div className="page">
      <header>
        <h1>ことばで絞り込み(GridAskBar)を本物の Claude で確かめる</h1>
        <p className="muted">
          ビルド: {__BUILD_INFO__}。キーはこのページの中だけで使い、Anthropic の API へ直接送ります(ほかへは送りません)。
          AI へ送るのはガイドのサーバーの例と同じ中身(列の説明・今の条件・頼みの文)で、行のデータは送りません。実行中はこのタブを
          前に出したままにしてください(後ろにすると表の描き直しが止まります)。目安の費用は 3 つのモデルを合わせて $1〜2 です。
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
          考える量(effort。ガイドの例は low)
          <select value={effort} disabled={running} onChange={(event) => setEffort(event.currentTarget.value as Effort)}>
            <option value="low">low</option>
            <option value="medium">medium</option>
            <option value="high">high</option>
          </select>
        </label>
        <label>
          頼みを絞る
          <input
            value={caseFilter}
            placeholder="空 = すべて(例: D1, E5, K2)"
            disabled={running}
            onChange={(event) => setCaseFilter(event.currentTarget.value)}
          />
        </label>
        <div className="buttons">
          <button type="button" className="primary" onClick={() => void run()} disabled={running}>
            すべて実行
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
        {shownModels.map((model) => {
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
            {shownModels.map((model) => (
              <th key={model.id}>{model.label}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {CASES.map((evalCase) => (
            <tr key={evalCase.id}>
              <td>{evalCase.id}</td>
              <td>{evalCase.request}</td>
              <td className="muted">{evalCase.expect}</td>
              {shownModels.map((model) => {
                const key = `${evalCase.id}|${model.id}`;
                const cell = cells[key];
                let label = '';
                let className = '';
                if (cell === 'running') {
                  label = '…';
                  className = 'running';
                } else if (cell) {
                  label = `${STATUS_MARK[cell.status]} ${(cell.ms / 1000).toFixed(1)} 秒 ${formatUsd(cell.costUsd)}`;
                  className = cell.status === 'setup' ? 'error' : cell.status;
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
            <strong>バーの読み:</strong> {detail.phase || '-'}
            {detail.dropped.length > 0 ? ` / 使えなかった: ${detail.dropped.join(' / ')}` : ''}
            {detail.kept.length > 0 ? ` / 残した: ${detail.kept.join(' / ')}` : ''}
            {detail.unsupported ? ` / AI の知らせ: ${detail.unsupported}` : ''}
          </p>
          <p>
            <strong>バーの表示:</strong> {detail.barText || '(なし)'}
          </p>
          <p className="muted">
            終わり方 {detail.stopReason || '-'} / 入力 {detail.usage.input} / 出力 {detail.usage.output} / {formatUsd(detail.costUsd)} /{' '}
            {(detail.ms / 1000).toFixed(1)} 秒 / 見えている行 {detail.after.shown}
            {detail.adjustments.length > 0 ? ` / 外した設定: ${detail.adjustments.join(', ')}` : ''}
          </p>
          <h3>AI の答え</h3>
          <pre className="output">{detail.raw ?? '(なし)'}</pre>
          <h3>反映した後の条件と並び</h3>
          <pre>{JSON.stringify({ filters: detail.after.filters, sort: detail.after.sort, hidden: detail.after.hidden }, null, 1)}</pre>
          <h3>AI へ送った prompt</h3>
          <pre>{detail.prompt}</pre>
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