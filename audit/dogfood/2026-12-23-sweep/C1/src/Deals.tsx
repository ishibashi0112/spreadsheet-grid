import { useEffect, useRef, useState } from 'react';
import { SpreadsheetGrid, type GridCellNote, type GridColumn, type SpreadsheetGridHandle } from '@ishibashi0112/spreadsheet-grid';
import { useGridAgentTools, type GridAgentAction } from '@ishibashi0112/spreadsheet-grid/ai';
import { columnGroups, columns as initialColumns } from './columns';
import { createDeal, createDeals, type Deal } from './data';
import * as slots from './slots';
import { AgentConfirmDialog, useAgentConfirm } from './confirm';

const count = Number(new URLSearchParams(location.search).get('n') ?? 120);
const btn = 'rounded border border-slate-300 bg-white px-2 py-1 text-sm disabled:opacity-40 dark:border-slate-600 dark:bg-slate-800';

type Out = { ok?: boolean; error?: string; rows?: { key: string }[] } & Record<string, unknown>;

export function Deals() {
  const [rows, setRowsState] = useState(() => createDeals(count));
  const [columns, setColumns] = useState<GridColumn<Deal>[]>(initialColumns);
  const [notes, setNotes] = useState<GridCellNote[]>([{ rowKey: 'D-0002', columnKey: 'price', text: '値引きの相談中' }]);
  const [unsaved, setUnsaved] = useState(0);
  const [hasDraft, setHasDraft] = useState(false);
  const [askConfirm, setAskConfirm] = useState(true);
  const [allMenus, setAllMenus] = useState(false);
  const [dayOnly, setDayOnly] = useState(false);
  const [paged, setPaged] = useState(true);
  const [log, setLog] = useState<string[]>([]);
  const gridRef = useRef<SpreadsheetGridHandle<Deal>>(null);
  const { pending, confirm } = useAgentConfirm();
  const events = useRef<{ type: string; data: unknown }[]>([]);
  const push = (type: string, data: unknown) => events.current.push({ type, data });

  const setRows = (next: Deal[]) => {
    push('rows', next);
    setRowsState(next);
  };

  const actions: GridAgentAction<Deal>[] = [
    {
      name: 'approve', title: '承認する', description: '見積の案件を承認済みにする',
      available: (row) => row.status === 'quote' || '見積の案件だけ承認できます',
      run: ({ rows: targets }) => {
        const ids = new Set(targets.map((r) => r.id));
        gridRef.current?.applyRows((prev) => prev.map((r) => (ids.has(r.id) ? { ...r, approved: true } : r)));
        return { approved: [...ids] };
      },
    },
    {
      name: 'summary', title: '集計を見る', description: '行の金額の合計を返す', readOnly: true,
      run: ({ rows: targets }) => ({ total: targets.reduce((s, r) => s + (r.qty ?? 0) * (r.price ?? 0), 0), count: targets.length }),
    },
    {
      name: 'raise', title: '確度を上げる', description: '確度を指定の点だけ上げる', confirm: false,
      input: { type: 'object', properties: { points: { type: 'integer', minimum: 1, maximum: 50 } }, required: ['points'] },
      run: ({ rows: targets, input }) => {
        const { points } = input as { points: number };
        const ids = new Set(targets.map((r) => r.id));
        gridRef.current?.applyRows((prev) => prev.map((r) => (ids.has(r.id) ? { ...r, score: Math.min(100, r.score + points) } : r)));
        return { raised: ids.size };
      },
    },
  ];

  const agentTools = useGridAgentTools({
    grid: gridRef, columns, columnGroups, name: 'deals', description: '案件と受注の表',
    readRows: true, readSelection: true, editCells: true, editNotes: true, addRows: true, deleteRows: true,
    allowRowSelection: true, allowColumnLayout: true, allowColumnVisibility: true,
    actions,
    ...(askConfirm ? { confirm } : {}),
    onToolCall: ({ name, output }) => setLog((l) => [`${name}: ${JSON.stringify(output).slice(0, 160)}`, ...l].slice(0, 30)),
  });

  const call = async (name: string, input: unknown) => (await agentTools.execute(`deals_${name}`, input)) as Out;

  /** 決まった手順で道具を呼ぶ模擬エージェント */
  const agents: Record<string, () => Promise<unknown>> = {
    '期限切れの見積を失注に': async () => {
      const found = await call('find_rows', { where: [{ column: 'status', op: 'equals', values: ['見積'] }], totals: ['amount'], groupBy: null, start: 0, count: 3, columns: ['title', 'status'] });
      const keys = (found.rows ?? []).map((r) => r.key);
      return call('set_cells', { edits: keys.map((rowKey) => ({ rowKey, column: 'status', value: '失注' })) });
    },
    '行を 2 つ足す': () => call('add_rows', { rows: [
      { cells: [{ column: 'title', value: 'AI の案件 1' }, { column: 'owner', value: '青木' }, { column: 'customer', value: '山手電機' }, { column: 'qty', value: 3 }, { column: 'price', value: 2000 }, { column: 'tags', value: ['急ぎ', '新規'] }] },
      { cells: [{ column: 'title', value: 'AI の案件 2' }, { column: 'owner', value: 'p2' }, { column: 'due', value: '2027-02-03' }] },
    ], before: null, after: null }),
    '先頭の 2 行を消す': async () => {
      const read = await call('read_rows', { start: 0, count: 2, columns: ['title'] });
      return call('delete_rows', { rowKeys: (read.rows ?? []).map((r) => r.key) });
    },
    'メモを付ける': async () => {
      const read = await call('read_rows', { start: 0, count: 1, columns: null });
      return call('set_notes', { notes: (read.rows ?? []).map((r) => ({ rowKey: r.key, column: 'title', text: 'AI のメモ' })) });
    },
    '未保存を見て戻す': async () => {
      await call('read_changes', { start: 0, count: 50 });
      return call('revert_changes', { rowKeys: null });
    },
    '承認する': async () => {
      const found = await call('find_rows', { where: [{ column: 'status', op: 'equals', values: ['見積'] }], totals: null, groupBy: null, start: 0, count: 1, columns: null });
      return call('approve', { rowKeys: (found.rows ?? []).map((r) => r.key) });
    },
  };

  const save = async () => {
    const grid = gridRef.current;
    if (!grid) return;
    grid.commitNewRow();
    const changes = grid.getChanges();
    push('save', changes);
    await new Promise((r) => setTimeout(r, 300));
    grid.markChangesSaved(changes);
  };

  useEffect(() => {
    Object.assign(window, { __app: { grid: gridRef, rows, notes, agentTools, events: events.current, setRowsState } });
  });

  return (
    <section className="flex h-full flex-col gap-2">
      <div className="flex flex-wrap items-center gap-2">
        <button type="button" className={btn} disabled={unsaved === 0 && !hasDraft} onClick={() => void save()}>保存({unsaved})</button>
        <button type="button" className={btn} onClick={() => gridRef.current?.undo()}>戻す</button>
        <button type="button" className={btn} onClick={() => gridRef.current?.redo()}>やり直す</button>
        <button type="button" className={btn} onClick={() => gridRef.current?.openAdvancedFilter()}>詳細フィルター</button>
        <button type="button" className={btn} onClick={() => void gridRef.current?.print({ title: '案件一覧' }).then((r) => push('print', r))}>印刷</button>
        <label className="text-sm"><input type="checkbox" checked={askConfirm} onChange={(e) => setAskConfirm(e.target.checked)} /> 確認</label>
        <label className="text-sm"><input type="checkbox" checked={allMenus} onChange={(e) => setAllMenus(e.target.checked)} /> 右クリックも自前</label>
        <label className="text-sm"><input type="checkbox" checked={dayOnly} onChange={(e) => setDayOnly(e.target.checked)} /> 日だけ自前</label>
        <label className="text-sm"><input type="checkbox" checked={paged} onChange={(e) => setPaged(e.target.checked)} /> ページ</label>
      </div>
      <div className="flex flex-wrap gap-1">
        {Object.entries(agents).map(([name, run]) => (
          <button key={name} type="button" className={`${btn} border-teal-500`} onClick={() => void run().then((r) => push('agent', { name, r }))}>🤖 {name}</button>
        ))}
      </div>
      <SpreadsheetGrid
        ref={gridRef}
        className="deals bg-white dark:bg-slate-900"
        theme="class"
        height={560}
        rows={rows}
        onRowsChange={setRows}
        columns={columns}
        onColumnsChange={setColumns}
        columnGroups={columnGroups}
        rowKeyGetter={(row) => row.id}
        createRow={createDeal}
        newRow={{ onDraftChange: (draft) => setHasDraft(draft !== null) }}
        trackChanges={{ rows: true }}
        onChangesChange={(c) => { setUnsaved(c.rowCount + (c.addedCount ?? 0) + (c.removedCount ?? 0)); push('changes', c); }}
        pagination={paged ? { pageSize: 25, pageSizeOptions: [10, 25, 50] } : false}
        headerFilters
        filterConditions={2}
        enableColumnFilter
        enableGlobalFilter
        globalFilterMatch="both"
        enableColumnMenu
        enableAdvancedFilter
        showFilterChipBar
        enableRowSelection
        find={{ replace: true }}
        totalRow
        fillHandle
        enableContextMenu="standard"
        cellNotes={notes}
        onCellNotesChange={(next, change) => { push('notes', change); setNotes(next); }}
        copyFormat="rich"
        onPasteSkipped={(info) => push('pasteSkipped', info)}
        optionHeight={32}
        renderCalendar={dayOnly ? undefined : slots.renderCalendar}
        renderCalendarDay={slots.renderCalendarDay}
        renderOption={slots.renderOption}
        renderMenu={allMenus ? slots.renderAllMenus : slots.renderColumnMenu}
        renderMenuItem={slots.renderMenuItem}
        renderNoteEditor={slots.renderNoteEditor}
        renderFindBar={slots.renderFindBar}
      />
      <ol className="max-h-24 overflow-auto text-xs text-slate-500">{log.map((l, i) => <li key={i}>{l}</li>)}</ol>
      <AgentConfirmDialog pending={pending} />
    </section>
  );
}
