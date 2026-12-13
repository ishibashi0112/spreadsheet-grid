import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  SpreadsheetGrid,
  numberFormatter,
  type GridColumn,
  type GridColumnGroup,
  type GridRowHeightContext,
  type GridRowValidationResult,
  type GridRowEditStopParams,
  type GridRowEditParams,
  type SpreadsheetGridHandle,
} from '@ishibashi0112/spreadsheet-grid';
import { ACCOUNTS, DEPTS, STAFF, STATUSES, isLabel, withLabels, type LabelRow, type LedgerRow, type Txn } from './data';
import { fetchLedger, saveTxn, serverLog, setFailEvery } from './fakeServer';

// ---------------------------------------------------------------- 設定(URL と画面の切り替え)

type HeightMode = 'dense' | 'sparse' | 'tall' | 'flat' | 'none';

type Opts = {
  n: number;
  h: HeightMode;
  page: boolean;
  group: boolean;
  tree: boolean;
  newRow: boolean;
  span: boolean;
  hf: boolean;
  cg: boolean;
  pinnedRows: boolean;
  detail: boolean;
  label: boolean;
  auto: boolean;
  drag: boolean;
  anim: boolean;
  rowEdit: boolean;
  pinCols: boolean;
  dark: boolean;
};

const DEFAULTS: Opts = {
  n: 1_000_000,
  h: 'dense',
  page: false,
  group: false,
  tree: false,
  newRow: false,
  span: false,
  hf: false,
  cg: false,
  pinnedRows: false,
  detail: false,
  label: false,
  auto: false,
  drag: false,
  anim: true,
  rowEdit: false,
  pinCols: true,
  dark: false,
};

function readOpts(): Opts {
  const p = new URLSearchParams(location.search);
  const o: Opts = { ...DEFAULTS };
  for (const key of Object.keys(DEFAULTS) as (keyof Opts)[]) {
    const v = p.get(key);
    if (v == null) continue;
    if (key === 'n') o.n = Number(v);
    else if (key === 'h') o.h = v as HeightMode;
    else (o as Record<string, unknown>)[key] = v === '1';
  }
  return o;
}

function writeOpts(o: Opts) {
  const p = new URLSearchParams();
  for (const key of Object.keys(DEFAULTS) as (keyof Opts)[]) {
    if (o[key] === DEFAULTS[key]) continue;
    const v = o[key];
    p.set(key, typeof v === 'boolean' ? (v ? '1' : '0') : String(v));
  }
  history.replaceState(null, '', `${location.pathname}${p.size ? `?${p}` : ''}`);
}

// ---------------------------------------------------------------- 行の高さ(コンポーネントの外で作る)

export const stats = { heightCalls: 0, labelCalls: 0, pinnedCalls: 0 };

const heightDense = (row: LedgerRow, ctx: GridRowHeightContext): number | undefined => {
  stats.heightCalls++;
  if (ctx.pinned === 'top') {
    stats.pinnedCalls++;
    return 48;
  }
  if (ctx.pinned === 'bottom') {
    stats.pinnedCalls++;
    return 72;
  }
  if (isLabel(row)) {
    stats.labelCalls++;
    return 30;
  }
  const n = row.memo.length;
  return n <= 14 ? undefined : n <= 32 ? 56 : n <= 60 ? 84 : 120;
};

const heightSparse = (row: LedgerRow, ctx: GridRowHeightContext): number | undefined => {
  stats.heightCalls++;
  if (ctx.pinned) {
    stats.pinnedCalls++;
    return 60;
  }
  if (isLabel(row)) {
    stats.labelCalls++;
    return 30;
  }
  return row.status === '差戻し' ? 96 : undefined;
};

const heightTall = (row: LedgerRow, ctx: GridRowHeightContext): number | undefined => {
  stats.heightCalls++;
  if (ctx.pinned) return 100;
  if (isLabel(row)) {
    stats.labelCalls++;
    return 30;
  }
  return row.memo.length <= 14 ? 80 : 160;
};

// 「そろえる」を関数で書いたもの(すべて rowHeight)
const heightFlat = (): undefined => {
  stats.heightCalls++;
  return undefined;
};

const HEIGHT_FNS = { dense: heightDense, sparse: heightSparse, tall: heightTall, flat: heightFlat, none: undefined } as const;

// ---------------------------------------------------------------- 列・検査

const rowKeyGetter = (row: LedgerRow) => row.id;
const TODAY = new Date().toISOString().slice(0, 10);

const validateRow = (row: LedgerRow): GridRowValidationResult => {
  if (isLabel(row)) return undefined;
  const errors: Record<string, string> = {};
  if (!row.memo || !row.memo.trim()) errors.memo = '摘要は必須です';
  if (row.amount === 0 || row.amount == null || Number.isNaN(row.amount)) errors.amount = '金額は 0 以外にします';
  if (row.status === '承認済' && !row.staff) errors.staff = '承認済の行は担当が必須です';
  if (Object.keys(errors).length > 0) return errors;
  if (row.date > TODAY) return '未来の日付の取引は登録できません';
  return undefined;
};

const yen = numberFormatter();

function buildColumns(o: Opts): GridColumn<LedgerRow>[] {
  return [
    {
      key: 'id',
      title: '伝票番号',
      width: 104,
      pinned: o.pinCols ? 'left' : undefined,
      editable: false,
      valueFormatter: ({ value }) => (typeof value === 'number' && value > 0 ? `T${String(value).padStart(7, '0')}` : ''),
    },
    { key: 'date', title: '日付', width: 116, editor: { type: 'date' }, filterType: 'auto' },
    {
      key: 'dept',
      title: '部門',
      width: 104,
      editor: { type: 'select', options: DEPTS.map((d) => ({ value: d, label: d })) },
      ...(o.group ? { rowGroup: true } : {}),
      ...(o.span ? { spanRows: true } : {}),
    },
    {
      key: 'account',
      title: '勘定科目',
      width: 120,
      editor: { type: 'select', options: ACCOUNTS.map((d) => ({ value: d, label: d })) },
    },
    {
      key: 'memo',
      title: '摘要',
      width: 300,
      editor: { type: 'text', multiline: true },
      ...(o.auto ? { autoHeight: true } : { wrapText: true }),
    },
    {
      key: 'amount',
      title: '金額',
      width: 130,
      align: 'right',
      editor: { type: 'number' },
      valueFormatter: ({ value }) => (typeof value === 'number' ? yen({ value } as never) : ''),
      aggFunc: 'sum',
    },
    {
      key: 'staff',
      title: '担当',
      width: 120,
      editor: { type: 'select', options: [{ value: '', label: '(なし)' }, ...STAFF.map((d) => ({ value: d, label: d }))] },
    },
    {
      key: 'status',
      title: '状態',
      width: 96,
      pinned: o.pinCols ? 'right' : undefined,
      editor: { type: 'select', options: STATUSES.map((d) => ({ value: d, label: d })) },
    },
  ];
}

const COLUMN_GROUPS: GridColumnGroup[] = [
  { key: 'cls', title: '分類', children: ['date', 'dept', 'account'] },
  { key: 'body', title: '内容', children: ['memo', 'amount'] },
  { key: 'mgmt', title: '管理', children: ['staff', 'status'] },
];

const blankTxn = (id: number, memo: string, amount: number): Txn => ({
  kind: 'txn',
  id,
  parentId: null,
  date: '',
  dept: '',
  account: '',
  memo,
  amount,
  staff: '',
  status: '未承認',
});
const PINNED_TOP: LedgerRow[] = [blankTxn(-1, '予算(月額)', 50_000_000)];
const PINNED_BOTTOM: LedgerRow[] = [blankTxn(-2, '前年同月の実績(参考)', 46_200_000)];

let nextId = 2_000_000;
const createRow = (): LedgerRow => ({ ...blankTxn(nextId++, '', 0), date: TODAY });

// ---------------------------------------------------------------- 記録(Playwright から読む)

type LogEntry = { t: number; kind: string; detail: unknown };
const log: LogEntry[] = [];
const push = (kind: string, detail: unknown) => log.push({ t: Math.round(performance.now()), kind, detail });

declare global {
  interface Window {
    __rh3: Record<string, unknown>;
  }
}

// ---------------------------------------------------------------- 画面

export function App() {
  const [opts, setOpts] = useState<Opts>(readOpts);
  const [baseTxns, setBaseTxns] = useState<Txn[] | null>(null);
  const [rows, setRows] = useState<LedgerRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [toasts, setToasts] = useState<{ id: number; text: string; kind: 'ok' | 'error' }[]>([]);
  const [editing, setEditing] = useState<GridRowEditParams<LedgerRow> | null>(null);
  const [jump, setJump] = useState('500000');
  const gridRef = useRef<SpreadsheetGridHandle<LedgerRow>>(null);
  const rowsRef = useRef<LedgerRow[]>(rows);
  rowsRef.current = rows;

  const update = (patch: Partial<Opts>) =>
    setOpts((prev) => {
      const next = { ...prev, ...patch };
      writeOpts(next);
      return next;
    });

  // 行の取得
  useEffect(() => {
    let alive = true;
    setLoading(true);
    const t0 = performance.now();
    fetchLedger(opts.n, { tree: opts.tree }).then((txns) => {
      if (!alive) return;
      push('fetched', { n: txns.length, ms: Math.round(performance.now() - t0) });
      setBaseTxns(txns);
      setLoading(false);
    });
    return () => {
      alive = false;
    };
  }, [opts.n, opts.tree]);

  useEffect(() => {
    if (!baseTxns) return;
    setRows(opts.label ? withLabels(baseTxns) : baseTxns);
  }, [baseTxns, opts.label]);

  const toast = useCallback((text: string, kind: 'ok' | 'error' = 'ok') => {
    const id = Math.random();
    setToasts((t) => [...t, { id, text, kind }]);
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), 4000);
  }, []);

  const handleRowsChange = useCallback((next: LedgerRow[]) => {
    const prev = rowsRef.current;
    const changed: { id: unknown; fields: string[] }[] = [];
    if (next.length === prev.length) {
      for (let i = 0; i < next.length; i++) {
        const a = prev[i]!;
        const b = next[i]!;
        if (a !== b) {
          const fields = Object.keys(b).filter((k) => (a as Record<string, unknown>)[k] !== (b as Record<string, unknown>)[k]);
          changed.push({ id: b.id, fields });
          if (changed.length > 50) break;
        }
      }
    }
    push('onRowsChange', { prevLen: prev.length, nextLen: next.length, changed });
    rowsRef.current = next;
    setRows(next);
  }, []);

  const handleRowEditStart = useCallback((p: GridRowEditParams<LedgerRow>) => {
    push('onRowEditStart', { rowKey: p.rowKey, rowIndex: p.rowIndex });
    setEditing(p);
  }, []);

  const handleRowEditStop = useCallback(
    (p: GridRowEditStopParams<LedgerRow>) => {
      push('onRowEditStop', { rowKey: p.rowKey, rowIndex: p.rowIndex, reason: p.reason, changed: p.changed, row: p.row });
      setEditing(null);
      if (p.reason === 'save' && p.changed && !isLabel(p.row)) {
        const row = p.row;
        saveTxn(row).then(
          () => toast(`T${String(row.id).padStart(7, '0')} を保存しました`),
          (e: Error) => toast(`${e.message}。もう一度編集して保存してください`, 'error'),
        );
      }
    },
    [toast],
  );

  const columns = useMemo(() => buildColumns(opts), [opts]);
  const getRowHeight = HEIGHT_FNS[opts.h];

  const detailRow = useMemo(
    () =>
      opts.detail
        ? {
            height: 160,
            isExpandable: (row: LedgerRow) => !isLabel(row),
            render: ({ row, collapse }: { row: LedgerRow; collapse: () => void }) =>
              isLabel(row) ? null : (
                <div className="flex h-full flex-col gap-1 p-3 text-sm">
                  <div className="font-bold">
                    T{String(row.id).padStart(7, '0')} の明細({row.dept} / {row.account})
                  </div>
                  <div className="text-gray-600">{row.memo}</div>
                  <div>
                    金額 {yen({ value: row.amount } as never)} 円・担当 {row.staff || '—'}・状態 {row.status}
                  </div>
                  <button type="button" className="self-start rounded border px-2 py-0.5" onClick={collapse}>
                    閉じる
                  </button>
                </div>
              ),
          }
        : undefined,
    [opts.detail],
  );

  const labelRow = useMemo(
    () =>
      opts.label
        ? {
            isLabelRow: (row: LedgerRow): row is LabelRow => isLabel(row),
            getLabel: (row: LabelRow) => row.title,
            height: 30,
            sticky: true,
          }
        : undefined,
    [opts.label],
  );

  // Playwright 用
  useEffect(() => {
    window.__rh3 = {
      gridRef,
      log,
      stats,
      serverLog,
      setFailEvery,
      getRows: () => rowsRef.current,
      heightOf: (index: number, pinned?: 'top' | 'bottom') => {
        const fn = HEIGHT_FNS[readOpts().h];
        const row = pinned ? (pinned === 'top' ? PINNED_TOP : PINNED_BOTTOM)[index] : rowsRef.current[index];
        if (!row) return null;
        if (!fn) return 36;
        const saved = { ...stats };
        const v = fn(row, { rowIndex: index, rowKey: row.id, ...(pinned ? { pinned } : {}) });
        Object.assign(stats, saved);
        return v == null || v <= 0 ? 36 : v;
      },
      heightOfKey: (key: string) => {
        const rows = rowsRef.current;
        const w = window as unknown as { __keyIndex?: { rows: LedgerRow[]; map: Map<string, number> } };
        if (!w.__keyIndex || w.__keyIndex.rows !== rows) {
          const map = new Map<string, number>();
          rows.forEach((r, i) => map.set(String(r.id), i));
          w.__keyIndex = { rows, map };
        }
        const i = w.__keyIndex.map.get(String(key));
        if (i == null) return null;
        const row = rows[i]!;
        if (isLabel(row)) return 30;
        const fn = HEIGHT_FNS[readOpts().h];
        if (!fn) return 36;
        const saved = { ...stats };
        const v = fn(row, { rowIndex: i, rowKey: row.id });
        Object.assign(stats, saved);
        return v == null || v <= 0 ? 36 : v;
      },
      setOpts: update,
      externalUpdate: (id: number, patch: Partial<Txn>) => {
        const next = rowsRef.current.map((r) => (r.id === id && !isLabel(r) ? { ...r, ...patch } : r));
        push('externalUpdate', { id, patch });
        rowsRef.current = next;
        setRows(next);
      },
      externalRemove: (id: number) => {
        const next = rowsRef.current.filter((r) => r.id !== id);
        push('externalRemove', { id });
        rowsRef.current = next;
        setRows(next);
      },
      externalInsertTop: () => {
        const next = [{ ...blankTxn(nextId++, '外から足した行', 100), date: '2020-01-01' }, ...rowsRef.current];
        push('externalInsertTop', {});
        rowsRef.current = next;
        setRows(next);
      },
    };
  });

  const t = (k: keyof Opts, label: string) => (
    <label key={k} className="inline-flex items-center gap-1 whitespace-nowrap">
      <input type="checkbox" checked={opts[k] as boolean} onChange={(e) => update({ [k]: e.target.checked })} data-opt={k} />
      {label}
    </label>
  );

  return (
    <div className={`flex h-full flex-col ${opts.dark ? 'dark bg-zinc-900 text-zinc-100' : 'bg-white text-zinc-900'}`}>
      <header className="flex flex-wrap items-center gap-x-4 gap-y-1 border-b border-zinc-300 px-3 py-2 text-sm">
        <h1 className="text-base font-bold">取引明細</h1>
        <label className="inline-flex items-center gap-1">
          行数
          <select
            value={opts.n}
            onChange={(e) => update({ n: Number(e.target.value) })}
            className="rounded border border-zinc-300 px-1"
            data-opt="n"
          >
            {[1_000_000, 300_000, 30_000, 1_000].map((n) => (
              <option key={n} value={n}>
                {n.toLocaleString()}
              </option>
            ))}
          </select>
        </label>
        <label className="inline-flex items-center gap-1">
          行の高さ
          <select
            value={opts.h}
            onChange={(e) => update({ h: e.target.value as HeightMode })}
            className="rounded border border-zinc-300 px-1"
            data-opt="h"
          >
            <option value="dense">摘要の長さ(密)</option>
            <option value="sparse">差戻しだけ高く(疎)</option>
            <option value="tall">すべて高く</option>
            <option value="flat">そろえる(関数)</option>
            <option value="none">そろえる</option>
          </select>
        </label>
        {t('rowEdit', '行ごとに編集')}
        {t('page', 'ページ送り')}
        {t('group', '部門でまとめる')}
        {t('tree', '伝票の階層')}
        {t('newRow', '入力行')}
        {t('span', '部門を結合')}
        {t('hf', '見出しのフィルター')}
        {t('cg', '列のグループ')}
        {t('pinnedRows', '予算行と合計')}
        {t('detail', '展開行')}
        {t('label', '区分の見出し')}
        {t('auto', '摘要を伸ばす')}
        {t('drag', '行のドラッグ')}
        {t('anim', '動き')}
        {t('pinCols', '列の固定')}
        {t('dark', 'ダーク')}
      </header>
      <div className="flex flex-wrap items-center gap-2 border-b border-zinc-200 px-3 py-1.5 text-sm">
        <input
          value={jump}
          onChange={(e) => setJump(e.target.value)}
          className="w-28 rounded border border-zinc-300 px-1"
          aria-label="移動する行の番号"
          data-testid="jump"
        />
        <button
          type="button"
          className="rounded bg-blue-600 px-2 py-0.5 text-white"
          onClick={() => gridRef.current?.scrollToRow(Number(jump) - 1, { align: 'start' })}
        >
          その行へ
        </button>
        <button type="button" className="rounded border px-2 py-0.5" onClick={() => gridRef.current?.revealRow(Number(jump))}>
          伝票番号で表示
        </button>
        <span className="text-zinc-500">
          {loading ? '読み込み中…' : `${rows.length.toLocaleString()} 行`}
          {editing ? `・T${String(editing.rowKey).padStart(7, '0')} を編集中` : ''}
        </span>
        <button
          type="button"
          className="ml-auto rounded border px-2 py-0.5"
          data-testid="save-all"
          onClick={() => {
            const ok = gridRef.current?.stopRowEdit();
            push('stopRowEdit', { ok });
            if (editing && ok === false) {
              toast('検査を通らない行があるため保存できません', 'error');
              return;
            }
            toast('すべて保存しました');
          }}
        >
          すべて保存
        </button>
      </div>
      <main className="relative min-h-0 flex-1 p-2">
        <SpreadsheetGrid<LedgerRow, LabelRow>
          ref={gridRef}
          rows={rows}
          onRowsChange={handleRowsChange}
          columns={columns}
          rowKeyGetter={rowKeyGetter}
          height="100%"
          loading={loading}
          theme={opts.dark ? 'dark' : 'light'}
          getRowHeight={getRowHeight}
          editMode={opts.rowEdit ? 'row' : 'cell'}
          validateRow={opts.rowEdit ? validateRow : undefined}
          onRowEditStart={handleRowEditStart}
          onRowEditStop={handleRowEditStop}
          find
          pagination={opts.page ? { pageSize: 100, pageSizeOptions: [50, 100, 500] } : undefined}
          treeData={opts.tree ? { getParentKey: (row) => (isLabel(row) ? null : row.parentId), column: 'memo' } : undefined}
          newRow={opts.newRow}
          createRow={createRow}
          headerFilters={opts.hf}
          columnGroups={opts.cg ? COLUMN_GROUPS : undefined}
          pinnedTopRows={opts.pinnedRows ? PINNED_TOP : undefined}
          pinnedBottomRows={opts.pinnedRows ? PINNED_BOTTOM : undefined}
          totalRow={opts.pinnedRows ? { label: '合計' } : undefined}
          detailRow={detailRow}
          labelRow={labelRow}
          autoHeight={opts.auto}
          enableRowDrag={opts.drag}
          animateRows={opts.anim}
        />
        <div className="pointer-events-none fixed right-4 bottom-4 flex flex-col gap-2" aria-live="polite">
          {toasts.map((x) => (
            <div
              key={x.id}
              className={`rounded px-3 py-2 text-sm text-white shadow ${x.kind === 'error' ? 'bg-red-600' : 'bg-emerald-600'}`}
            >
              {x.text}
            </div>
          ))}
        </div>
      </main>
    </div>
  );
}
