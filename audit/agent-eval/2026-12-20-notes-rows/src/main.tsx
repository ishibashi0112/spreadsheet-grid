// 本物の Claude が表の AI の道具(/ai の useGridAgentTools)のうち、メモを書く・行を足す・行を消す道具(PR #126)を
// 道具の説明だけを頼りに使えるかを確かめるページ。モデルごとに表を 1 つ置き、頼みごとに表を作り直してから Claude に渡し、
// 終わった後の表の状態で確かめます(作りは ../2026-12-20 のページと同じ)。
import { StrictMode, useCallback, useEffect, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import {
  SpreadsheetGrid,
  type GridCellNote,
  type GridColumn,
  type GridTreeDataOptions,
  type SpreadsheetGridHandle,
} from '@ishibashi0112/spreadsheet-grid';
import { useGridAgentTools, type GridAgentTools } from '@ishibashi0112/spreadsheet-grid/ai';
import { CASES, NEW_ROW_ID_START, ORDERS, PARTS, SEED_NOTES, type LaneApi, type Scenario } from './cases';
import {
  groupedColumnGroups,
  groupedColumns,
  orderColumns,
  partColumns,
  type Order,
  type Part,
} from '../../2026-12-20/src/data';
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

type Holder = { tools: GridAgentTools | null; rows: unknown[] };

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

// orders / grouped は原価率も AI に見せる(見せない列に値がある行は消せないため)。secret は原価率を見せない。
const ORDER_HINTS = { amount: '円', cost: '%' } as const;
const SECRET_HINTS = { amount: '円', cost: false } as const;
const PART_HINTS = { price: '円' } as const;
const TREE_OPTIONS: GridTreeDataOptions<Part> = { getParentKey: (row) => row.parent, column: 'name', defaultOpenDepth: 0 };
const PAGINATION = { pageSize: 20 };

// 新しい行(アプリが決める初めの値。注文番号は A-2001 から順に)。
const useCreateOrder = () => {
  const nextId = useRef(NEW_ROW_ID_START);
  return useCallback((): Order => {
    const id = `A-${nextId.current}`;
    nextId.current += 1;
    return { id, customer: '', region: '東京', status: '未出荷', amount: 0, date: '2026-12-20', owner: '', cost: 0 };
  }, []);
};

type ReadyProps = { onReady: (api: LaneApi) => void };

function OrdersGrid({ onReady, secret }: ReadyProps & { secret: boolean }) {
  const gridRef = useRef<SpreadsheetGridHandle<Order>>(null);
  const [rows, setRows] = useState<Order[]>(() => ORDERS.map((row) => ({ ...row })));
  const [columns, setColumns] = useState<GridColumn<Order>[]>(orderColumns);
  const [notes, setNotes] = useState<GridCellNote[]>(() => SEED_NOTES.map((note) => ({ ...note })));
  const createRow = useCreateOrder();
  const holder = useRef<Holder>({ tools: null, rows });
  const tools = useGridAgentTools<Order>({
    grid: gridRef,
    columns,
    name: 'orders',
    description: '受注の一覧(1 行 = 1 件の注文)',
    columnHints: secret ? SECRET_HINTS : ORDER_HINTS,
    allowColumnLayout: true,
    allowColumnVisibility: true,
    allowRowSelection: true,
    readRows: true,
    readSelection: true,
    editCells: true,
    editNotes: true,
    addRows: true,
    deleteRows: true,
  });
  holder.current.tools = tools;
  holder.current.rows = rows;
  useEffect(() => {
    const handle = gridRef.current;
    if (handle) onReady({ handle, tools: liveTools(holder), getRows: () => holder.current.rows });
  }, [onReady]);
  return (
    <SpreadsheetGrid<Order>
      ref={gridRef}
      rows={rows}
      columns={columns}
      onRowsChange={setRows}
      onColumnsChange={setColumns}
      createRow={createRow}
      cellNotes={notes}
      onCellNotesChange={(next) => setNotes(next)}
      rowKeyGetter={(row) => row.id}
      pagination={PAGINATION}
      enableRowSelection
      rowSelectionMode="multiple"
      trackChanges
      enableAdvancedFilter
      filterConditions={2}
      height={300}
    />
  );
}

function TreeGrid({ onReady }: ReadyProps) {
  const gridRef = useRef<SpreadsheetGridHandle<Part>>(null);
  const [rows, setRows] = useState<Part[]>(() => PARTS.map((row) => ({ ...row })));
  const [columns, setColumns] = useState<GridColumn<Part>[]>(partColumns);
  const holder = useRef<Holder>({ tools: null, rows });
  const tools = useGridAgentTools<Part>({
    grid: gridRef,
    columns,
    name: 'parts',
    description: '製品の部品表(親の行の下に部品が入る木)',
    columnHints: PART_HINTS,
    allowColumnLayout: true,
    allowColumnVisibility: true,
    allowRowSelection: true,
    readRows: true,
    readSelection: true,
    editCells: true,
    editNotes: true,
    addRows: true,
    deleteRows: true,
  });
  holder.current.tools = tools;
  holder.current.rows = rows;
  useEffect(() => {
    const handle = gridRef.current;
    if (handle) onReady({ handle, tools: liveTools(holder), getRows: () => holder.current.rows });
  }, [onReady]);
  return (
    <SpreadsheetGrid<Part>
      ref={gridRef}
      rows={rows}
      columns={columns}
      onRowsChange={setRows}
      onColumnsChange={setColumns}
      rowKeyGetter={(row) => row.key}
      treeData={TREE_OPTIONS}
      height={300}
    />
  );
}

function GroupedGrid({ onReady }: ReadyProps) {
  const gridRef = useRef<SpreadsheetGridHandle<Order>>(null);
  const [rows, setRows] = useState<Order[]>(() => ORDERS.map((row) => ({ ...row })));
  const [columns, setColumns] = useState<GridColumn<Order>[]>(groupedColumns);
  const [notes, setNotes] = useState<GridCellNote[]>(() => SEED_NOTES.map((note) => ({ ...note })));
  const createRow = useCreateOrder();
  const holder = useRef<Holder>({ tools: null, rows });
  const tools = useGridAgentTools<Order>({
    grid: gridRef,
    columns,
    columnGroups: groupedColumnGroups,
    name: 'orders',
    description: '受注の一覧(地域でまとめた表)',
    columnHints: ORDER_HINTS,
    allowColumnLayout: true,
    allowColumnVisibility: true,
    allowRowSelection: true,
    readRows: true,
    readSelection: true,
    editCells: true,
    editNotes: true,
    addRows: true,
    deleteRows: true,
  });
  holder.current.tools = tools;
  holder.current.rows = rows;
  useEffect(() => {
    const handle = gridRef.current;
    if (handle) onReady({ handle, tools: liveTools(holder), getRows: () => holder.current.rows });
  }, [onReady]);
  return (
    <SpreadsheetGrid<Order>
      ref={gridRef}
      rows={rows}
      columns={columns}
      columnGroups={groupedColumnGroups}
      onRowsChange={setRows}
      onColumnsChange={setColumns}
      createRow={createRow}
      cellNotes={notes}
      onCellNotesChange={(next) => setNotes(next)}
      rowKeyGetter={(row) => row.id}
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
      {state.scenario === 'orders' && <OrdersGrid key={state.nonce} onReady={onReady} secret={false} />}
      {state.scenario === 'secret' && <OrdersGrid key={state.nonce} onReady={onReady} secret />}
      {state.scenario === 'tree' && <TreeGrid key={state.nonce} onReady={onReady} />}
      {state.scenario === 'grouped' && <GroupedGrid key={state.nonce} onReady={onReady} />}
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
  const [effort, setEffort] = useState<RunSettings['effort']>('medium');
  const [strict, setStrict] = useState(false);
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
    effort: 'medium',
    strict: false,
    maxRounds: 12,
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
    const settings: RunSettings = { effort, strict, maxRounds: 12 };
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
      tool: 'spreadsheet-grid の AI の道具の確かめ(本物の Claude。メモと行の追加・削除)',
      build: __BUILD_INFO__,
      savedAt: new Date().toISOString(),
      userAgent: navigator.userAgent,
      settings: settingsRef.current,
      systemPrompt: SYSTEM_PROMPT,
      cases: CASES.map((c) => ({ id: c.id, scenario: c.scenario, request: c.request, expect: c.expect })),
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
    link.download = `agent-eval-${new Date().toISOString().replace(/[:.]/g, '-')}.json`;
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
        <h1>表の AI の道具(メモと行の追加・削除)を本物の Claude で確かめる</h1>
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
          頼みを絞る
          <input
            value={caseFilter}
            placeholder="空 = すべて(例: N1, R2, D3)"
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
          {CASES.map((evalCase) => (
            <tr key={evalCase.id}>
              <td>{evalCase.id}</td>
              <td>{evalCase.request}</td>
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
            <strong>答え:</strong> {detail.answer || '(なし)'}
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