// 追加(2.2.0 / メモの書き込みと行の追加・削除): set_notes・add_rows・delete_rows と、read_rows のメモ・get_view の許可の行を、
//   状態を持つハンドルの偽物で確かめます(本物のグリッドでは React 版の ai/gridAgentTools.integration.test.tsx)。
// @vitest-environment jsdom
import { describe, it, expect, vi } from 'vitest';
import { createGridAgentTools, type GridAgentConfirmRequest, type GridAgentTarget } from './gridAgentTools';
import type {
  GridCapabilities,
  GridCellNote,
  GridCellNoteEdit,
  GridColumn,
  GridDeleteRowsResult,
  GridExportOptions,
  GridInsertRowsOptions,
  GridInsertRowsResult,
  GridRowKey,
  GridSetCellNotesResult,
  GridState,
} from '../model/gridTypes.unbound';

type Row = { id: number; name: string; price: number | null; status: string; secret: string; total?: number };
const columns: GridColumn<Row>[] = [
  { key: 'name', title: '名前', width: 120, filterType: 'text', editor: { type: 'text' } },
  { key: 'price', title: '価格', width: 100, filterType: 'number', editor: { type: 'number' } },
  {
    key: 'status',
    title: '状態',
    width: 100,
    editor: {
      type: 'select',
      options: [
        { value: 'a', label: '在庫あり' },
        { value: 'b', label: '品切れ' },
      ],
    },
  },
  // 編集できない列(計算した値)。
  { key: 'total', title: '合計', width: 100, getValue: (row) => (row.price ?? 0) * 2 },
  { key: 'secret', title: '秘密', width: 100, filterType: 'text', editor: { type: 'text' } },
];
const COLUMN_KEYS = ['name', 'price', 'status', 'total', 'secret'] as const;

const capabilities = (overrides: Partial<GridCapabilities> = {}): GridCapabilities => ({
  columnFilters: true,
  filterConditions: 1,
  advancedFilter: false,
  search: true,
  sort: true,
  pagination: false,
  treeData: false,
  rowGroups: false,
  detailRows: false,
  columnGroups: false,
  changeTracking: false,
  rowSelection: false,
  serverSide: false,
  readOnly: false,
  insertRows: true,
  deleteRows: true,
  cellNotes: true,
  editNotes: true,
  stableRowKeys: true,
  ...overrides,
});

type FakeOptions = {
  caps?: Partial<GridCapabilities> | undefined;
  // 今の表示に残す行の条件(絞り込み。省けばすべて)。
  filter?: ((row: Row) => boolean) | undefined;
  notes?: GridCellNote[] | undefined;
  secret?: boolean | undefined;
  // 画面に無い列(行のグループのまとめに使った列など。エクスポートには入る)。
  offScreen?: readonly string[] | undefined;
  // 道具が能力を読んだ後から読み込み中にする(道具は始めに読み込みの終わりを待つため)。
  loadingAfterCapabilities?: boolean | undefined;
};

const fake = (options: FakeOptions = {}) => {
  let rows: Row[] = [1, 2, 3, 4].map((id) => ({
    id,
    name: `品 ${id}`,
    price: id * 100,
    status: 'a',
    // 秘密の列に値があるのは 4 だけ(消す道具は見えない値のある行を消さない)。
    secret: options.secret === false || id !== 4 ? '' : '秘',
  }));
  let notes: GridCellNote[] = options.notes ?? [];
  let nextId = 100;
  let capabilitiesRead = false;
  const viewRows = () => rows.filter((row) => !options.filter || options.filter(row));
  const getExportData = vi.fn((exportOptions?: GridExportOptions) => {
    const all = viewRows();
    const from = exportOptions?.rows?.start ?? 0;
    const to = exportOptions?.rows ? from + exportOptions.rows.count : all.length;
    const picked = all.slice(from, to);
    return {
      columns: COLUMN_KEYS.map((key) => ({ key, title: key })),
      rows: picked.map((row) => COLUMN_KEYS.map((key) => ({ value: row[key as keyof Row], text: String(row[key as keyof Row] ?? '') }))),
      ...(exportOptions?.includeRowKeys ? { rowKeys: picked.map((row) => row.id) } : {}),
    };
  });
  const getCellNotes = vi.fn(() => notes.map((note) => ({ ...note })));
  const setCellNotes = vi.fn((edits: readonly GridCellNoteEdit[], dry?: { dryRun?: boolean | undefined }) => {
    const result: GridSetCellNotesResult = { written: 0, skipped: [] };
    let next = notes;
    for (const edit of edits) {
      if (viewRows().every((row) => row.id !== edit.rowKey)) {
        result.skipped.push({ rowKey: edit.rowKey, columnKey: edit.columnKey, reason: 'notShown' });
        continue;
      }
      const current = next.find((note) => note.rowKey === edit.rowKey && note.columnKey === edit.columnKey);
      if (current?.readOnly) {
        result.skipped.push({ rowKey: edit.rowKey, columnKey: edit.columnKey, reason: 'readOnly' });
        continue;
      }
      const text = edit.text.trim();
      if ((current?.text ?? '') === text) {
        result.skipped.push({ rowKey: edit.rowKey, columnKey: edit.columnKey, reason: 'unchanged' });
        continue;
      }
      next = next.filter((note) => note !== current);
      if (text !== '') {
        next = [...next, { rowKey: edit.rowKey, columnKey: edit.columnKey, text }];
      }
      result.written += 1;
    }
    if (dry?.dryRun !== true) {
      notes = next;
    }
    return result;
  });
  const insertRows = vi.fn((insert?: GridInsertRowsOptions): GridInsertRowsResult => {
    const values = insert?.values ?? [{}];
    if (values.length > 1000) {
      return { inserted: 0, rowKeys: [], skipped: [], marked: [], reason: 'tooMany' };
    }
    const anchor = insert?.before ?? insert?.after;
    if (anchor !== undefined && viewRows().every((row) => row.id !== anchor)) {
      return { inserted: 0, rowKeys: [], skipped: [], marked: [], reason: 'notShown' };
    }
    const result: GridInsertRowsResult = { inserted: values.length, rowKeys: [], skipped: [], marked: [] };
    const made: Row[] = values.map((entry, index) => {
      const row: Row = { id: nextId + index, name: '', price: null, status: 'a', secret: '' };
      for (const [key, value] of Object.entries(entry)) {
        if (key === 'price' && typeof value !== 'number') {
          result.skipped.push({ index, columnKey: key, reason: 'invalid', message: '数を入れてください' });
          continue;
        }
        if (key === 'status' && value !== 'a' && value !== 'b') {
          result.skipped.push({ index, columnKey: key, reason: 'notOption' });
          continue;
        }
        if (key === 'price' && typeof value === 'number' && value < 0) {
          result.marked.push({ rowKey: row.id, columnKey: key, message: '0 以上にしてください' });
        }
        (row as Record<string, unknown>)[key] = value;
      }
      return row;
    });
    if (insert?.dryRun === true) {
      return result;
    }
    nextId += values.length;
    result.rowKeys = made.map((row) => row.id);
    const at =
      insert?.before !== undefined
        ? rows.findIndex((row) => row.id === insert.before)
        : insert?.after !== undefined
          ? rows.findIndex((row) => row.id === insert.after) + 1
          : rows.length;
    rows = [...rows.slice(0, at), ...made, ...rows.slice(at)];
    return result;
  });
  const deleteRows = vi.fn((keys: readonly GridRowKey[], dry?: { dryRun?: boolean | undefined }): GridDeleteRowsResult<object> => {
    const result: GridDeleteRowsResult<Row> = { deleted: 0, rows: [], skipped: [] };
    for (const key of keys) {
      const row = viewRows().find((candidate) => candidate.id === key);
      if (!row) {
        result.skipped.push({ rowKey: key, reason: 'notShown' });
        continue;
      }
      result.rows.push(row);
    }
    result.deleted = result.rows.length;
    if (dry?.dryRun !== true) {
      rows = rows.filter((row) => !result.rows.includes(row));
    }
    return result;
  });
  const state: GridState = { version: 2, columnWidths: {}, filters: { globalText: '', columnFilters: {} }, sort: [] };
  const target: GridAgentTarget = {
    getState: () => state,
    applyState: vi.fn(),
    getRowCounts: () => ({ shown: viewRows().length, total: rows.length, loading: capabilitiesRead && options.loadingAfterCapabilities === true }),
    getRowKey: (index) => viewRows()[index]?.id ?? null,
    getViewRowIndex: (key) => viewRows().findIndex((row) => row.id === key),
    getColIndex: (key) => (options.offScreen?.includes(key) ? -1 : COLUMN_KEYS.indexOf(key as (typeof COLUMN_KEYS)[number])),
    getActiveCell: () => null,
    getSelection: () => null,
    revealRow: vi.fn(),
    scrollToRow: vi.fn(),
    getExportData,
    setCellValues: vi.fn(() => ({ written: 0, skipped: [], marked: [] })),
    getCapabilities: () => {
      capabilitiesRead = true;
      return capabilities(options.caps);
    },
    getCellNotes,
    setCellNotes,
    insertRows,
    deleteRows,
  };
  return {
    target,
    getCellNotes,
    setCellNotes,
    insertRows,
    deleteRows,
    rows: () => rows,
    notes: () => notes,
    edit: (id: number, patch: Partial<Row>) => {
      rows = rows.map((row) => (row.id === id ? { ...row, ...patch } : row));
    },
    setNotes: (next: GridCellNote[]) => {
      notes = next;
    },
  };
};

const agentOf = (target: GridAgentTarget, extra: Partial<Parameters<typeof createGridAgentTools<Row>>[0]> = {}) =>
  createGridAgentTools<Row>({
    grid: () => target,
    columns,
    columnHints: { secret: false },
    readRows: true,
    editNotes: true,
    addRows: true,
    deleteRows: true,
    ...extra,
  });

type Output = Record<string, unknown> & { ok: boolean; error?: string };
const run = async (agent: ReturnType<typeof agentOf>, name: string, input: Record<string, unknown>) =>
  (await agent.execute(name, input)) as Output;

describe('道具の出し入れと get_view の許可(2.2.0)', () => {
  it('3 つとも opt-in(既定では出さない)。0 は出さない', () => {
    const grid = fake();
    const names = (extra: Partial<Parameters<typeof createGridAgentTools<Row>>[0]>) =>
      createGridAgentTools<Row>({ grid: () => grid.target, columns, ...extra }).tools.map((tool) => tool.name);
    const base = names({});
    expect(base).not.toContain('grid_set_notes');
    expect(base).not.toContain('grid_add_rows');
    expect(base).not.toContain('grid_delete_rows');
    const all = names({ editNotes: true, addRows: true, deleteRows: true });
    expect(all).toEqual(expect.arrayContaining(['grid_set_notes', 'grid_add_rows', 'grid_delete_rows']));
    expect(names({ editNotes: { maxNotes: 0 }, addRows: { maxRows: 0 }, deleteRows: { maxRows: 0 } })).toEqual(base);
    // 書く道具なので、確かめが要る操作の印。消す道具は消した行の文字(利用者が書いたもの)も返す。
    const tools = createGridAgentTools<Row>({ grid: () => grid.target, columns, editNotes: true, addRows: true, deleteRows: true }).tools;
    for (const name of ['grid_set_notes', 'grid_add_rows']) {
      expect(tools.find((tool) => tool.name === name)?.annotations).toEqual({ readOnlyHint: false, consequentialHint: true });
    }
    expect(tools.find((tool) => tool.name === 'grid_delete_rows')?.annotations).toEqual({
      readOnlyHint: false,
      consequentialHint: true,
      untrustedContentHint: true,
    });
  });

  it('get_view は許した道具の使える・使えないを返し、行を足す道具だけでも書ける列を返す', async () => {
    const grid = fake({ caps: { deleteRows: false, editNotes: false } });
    const agent = agentOf(grid.target, { readRows: false });
    const view = (await agent.execute('grid_get_view', {})) as unknown as { allowed: string[]; editableColumns?: unknown };
    expect(view.allowed).toContain('Adding rows: allowed (grid_add_rows).');
    expect(view.allowed).toContain('Deleting rows: not available on this table.');
    expect(view.allowed).toContain('Cell notes: not available on this table.');
    expect(view.editableColumns).toBeDefined();
    const locked = fake({ caps: { readOnly: true } });
    const lockedView = (await agentOf(locked.target).execute('grid_get_view', {})) as unknown as { allowed: string[] };
    expect(lockedView.allowed).toContain('Adding rows: not now (the table is read-only or loading rows).');
  });
});

describe('read_rows のメモ(2.2.0)', () => {
  it('読める列の画面で書いたメモを行ごとに返す(AI に見せない列のメモは返さない)', async () => {
    const grid = fake({
      notes: [
        { rowKey: 2, columnKey: 'name', text: '仕入れ先に確認' },
        { rowKey: 2, columnKey: 'secret', text: '見せない' },
      ],
    });
    const agent = agentOf(grid.target);
    const output = (await agent.execute('grid_read_rows', { start: 0, count: 3, columns: ['name', 'price'] })) as unknown as {
      rows: { key: number; notes?: Record<string, string> }[];
    };
    expect(output.rows.map((row) => [row.key, row.notes])).toEqual([
      [1, undefined],
      [2, { name: '仕入れ先に確認' }],
      [3, undefined],
    ]);
  });

  it('メモが効いていない表では getCellNotes を呼ばない(/lazy で読む前の警告を出さない)', async () => {
    const grid = fake({ caps: { cellNotes: false, editNotes: false } });
    await agentOf(grid.target).execute('grid_read_rows', { start: 0, count: 2 });
    expect(grid.getCellNotes).not.toHaveBeenCalled();
  });
});

describe('set_notes(2.2.0)', () => {
  it('メモを書き、書かなかったメモを理由と返す(元に戻すに入らない)', async () => {
    const grid = fake({ notes: [{ rowKey: 3, columnKey: 'name', text: '固定', readOnly: true }] });
    const agent = agentOf(grid.target);
    const output = await run(agent, 'grid_set_notes', {
      notes: [
        { rowKey: 1, column: 'name', text: '要確認' },
        { rowKey: 2, column: 'secret', text: 'x' },
        { rowKey: 99, column: 'name', text: 'x' },
        { rowKey: 3, column: 'name', text: 'x' },
      ],
    });
    expect(output).toMatchObject({ ok: true, written: 1, undoable: false });
    expect(output.skipped).toEqual([
      { rowKey: 2, column: 'secret', reason: 'noColumn' },
      expect.objectContaining({ rowKey: 99, column: 'name', reason: 'notShown' }),
      expect.objectContaining({ rowKey: 3, column: 'name', reason: 'readOnly' }),
    ]);
    expect(grid.notes()).toContainEqual({ rowKey: 1, columnKey: 'name', text: '要確認' });
    // 空の文で消す。
    expect(await run(agent, 'grid_set_notes', { notes: [{ rowKey: '1', column: 'name', text: '' }] })).toMatchObject({ ok: true, written: 1 });
    expect(grid.notes().some((note) => note.rowKey === 1)).toBe(false);
  });

  it('同じセルを 2 回・上限を超える・書けない表は書かない', async () => {
    const grid = fake();
    const agent = agentOf(grid.target, { editNotes: { maxNotes: 2 } });
    const twice = await run(agent, 'grid_set_notes', {
      notes: [
        { rowKey: 1, column: 'name', text: 'a' },
        { rowKey: '1', column: 'name', text: 'b' },
      ],
    });
    expect(twice.ok).toBe(false);
    expect(twice.error).toContain('given twice');
    const many = await run(agent, 'grid_set_notes', {
      notes: [1, 2, 3].map((rowKey) => ({ rowKey, column: 'name', text: 'x' })),
    });
    expect(many.error).toContain('Write up to 2 notes');
    const off = fake({ caps: { editNotes: false } });
    expect((await run(agentOf(off.target), 'grid_set_notes', { notes: [] })).error).toContain('cannot be written');
    expect(grid.setCellNotes).not.toHaveBeenCalled();
  });

  it('confirm には前と後のメモを渡し、断られたら・聞く間にメモが変わったら書かない', async () => {
    const grid = fake({ notes: [{ rowKey: 1, columnKey: 'name', text: '前の文' }] });
    const requests: GridAgentConfirmRequest[] = [];
    const agent = agentOf(grid.target, {
      confirm: (request) => {
        requests.push(request);
        return true;
      },
    });
    const output = await run(agent, 'grid_set_notes', {
      notes: [
        { rowKey: 1, column: 'name', text: '後の文' },
        { rowKey: 2, column: 'price', text: '新しい' },
        { rowKey: 2, column: 'name', text: '' },
      ],
    });
    expect(output).toMatchObject({ ok: true, written: 2 });
    expect(requests[0]?.summary).toBe('2 件のメモを変えます(「名前」「価格」)');
    expect(requests[0]?.edits).toEqual([]);
    expect(requests[0]?.notes).toEqual([
      { rowKey: 1, columnKey: 'name', text: '後の文', previous: '前の文' },
      { rowKey: 2, columnKey: 'price', text: '新しい', previous: null },
    ]);
    // 無いメモを消す(unchanged)は確かめの前に外して返す。
    expect(output.skipped).toEqual([expect.objectContaining({ rowKey: 2, column: 'name', reason: 'unchanged' })]);

    const declined = agentOf(grid.target, { confirm: () => false });
    const before = grid.notes();
    expect((await run(declined, 'grid_set_notes', { notes: [{ rowKey: 1, column: 'name', text: 'x' }] })).error).toContain(
      'declined',
    );
    expect(grid.notes()).toBe(before);

    const moving = agentOf(grid.target, {
      confirm: () => {
        grid.setNotes([...grid.notes().filter((note) => note.rowKey !== 1), { rowKey: 1, columnKey: 'name', text: '人が直した' }]);
        return true;
      },
    });
    const moved = await run(moving, 'grid_set_notes', { notes: [{ rowKey: 1, column: 'name', text: 'AI の文' }] });
    expect(moved.error).toContain('changed while the user was asked');
    expect(grid.notes()).toContainEqual({ rowKey: 1, columnKey: 'name', text: '人が直した' });
  });
});

describe('add_rows(2.2.0)', () => {
  it('値を入れた行を最後に足し、入れなかった値を行の位置と返す(元に戻す 1 回)', async () => {
    const grid = fake();
    const agent = agentOf(grid.target);
    const output = await run(agent, 'grid_add_rows', {
      rows: [
        { cells: [{ column: 'name', value: '新しい品' }, { column: 'price', value: 500 }] },
        {
          cells: [
            { column: 'name', value: '次' },
            { column: 'price', value: 'たくさん' },
            { column: 'status', value: 'z' },
            { column: 'total', value: 9 },
            { column: 'secret', value: 's' },
          ],
        },
      ],
      before: null,
      after: null,
    });
    expect(output).toMatchObject({ ok: true, added: 2, rowKeys: [100, 101], undoable: true });
    expect(output.skipped).toEqual([
      { row: 1, column: 'total', reason: 'readOnly' },
      { row: 1, column: 'secret', reason: 'noColumn' },
      { row: 1, column: 'price', reason: 'invalid', message: '数を入れてください' },
      { row: 1, column: 'status', reason: 'notOption' },
    ]);
    // 見せない列・書けない列はハンドルへ渡さない。
    expect(grid.insertRows.mock.calls.at(-1)?.[0]?.values?.[1]).toEqual({ name: '次', price: 'たくさん', status: 'z' });
    expect(grid.rows().map((row) => row.id)).toEqual([1, 2, 3, 4, 100, 101]);
    expect(output.rowCounts).toEqual({ shown: 6, total: 6, loading: false });
  });

  it('before / after の行の隣に足し、両方・無い行は足さない', async () => {
    const grid = fake();
    const agent = agentOf(grid.target);
    expect(await run(agent, 'grid_add_rows', { rows: [{ cells: [] }], before: 2, after: null })).toMatchObject({ added: 1 });
    expect(await run(agent, 'grid_add_rows', { rows: [{ cells: [] }], before: null, after: '3' })).toMatchObject({ added: 1 });
    expect(grid.rows().map((row) => row.id)).toEqual([1, 100, 2, 3, 101, 4]);
    expect((await run(agent, 'grid_add_rows', { rows: [{ cells: [] }], before: 1, after: 2 })).error).toContain('not both');
    expect((await run(agent, 'grid_add_rows', { rows: [{ cells: [] }], before: 77, after: null })).error).toContain(
      'not in the current view',
    );
    expect(grid.rows()).toHaveLength(6);
  });

  it('絞り込みで隠れた行を数え、上限・書けない表・読み込み中は足さない', async () => {
    const grid = fake({ filter: (row) => row.price !== null });
    const agent = agentOf(grid.target, { addRows: { maxRows: 2 } });
    const hidden = await run(agent, 'grid_add_rows', { rows: [{ cells: [{ column: 'name', value: 'a' }] }], before: null, after: null });
    expect(hidden).toMatchObject({ ok: true, added: 1, hidden: 1 });
    expect(hidden.hiddenNote).toContain('hidden by the current filters');
    expect((await run(agent, 'grid_add_rows', { rows: [{ cells: [] }, { cells: [] }, { cells: [] }], before: null, after: null })).error).toContain(
      'Add up to 2 rows',
    );
    const off = fake({ caps: { insertRows: false } });
    expect((await run(agentOf(off.target), 'grid_add_rows', { rows: [{ cells: [] }], before: null, after: null })).error).toContain(
      'cannot be added',
    );
    const locked = fake({ caps: { readOnly: true } });
    expect((await run(agentOf(locked.target), 'grid_add_rows', { rows: [{ cells: [] }], before: null, after: null })).error).toContain(
      'Nothing was added',
    );
    expect(off.insertRows).not.toHaveBeenCalled();
    expect(locked.insertRows).not.toHaveBeenCalled();
    // 同じ列を 2 回渡した行は、どの行も足さない。
    const twice = await run(agent, 'grid_add_rows', {
      rows: [{ cells: [{ column: 'name', value: 'a' }, { column: 'name', value: 'b' }] }],
      before: null,
      after: null,
    });
    expect(twice.error).toContain('twice');
  });

  it('confirm には足す行の数と入れる値を渡し、断られたら足さない', async () => {
    const grid = fake();
    const requests: GridAgentConfirmRequest[] = [];
    const agent = agentOf(grid.target, {
      confirm: (request) => {
        requests.push(request);
        return request.rows?.length !== 1;
      },
    });
    const declined = await run(agent, 'grid_add_rows', {
      rows: [{ cells: [{ column: 'name', value: 'x' }, { column: 'status', value: 'z' }] }],
      before: null,
      after: null,
    });
    expect(declined.error).toContain('declined');
    expect(requests[0]).toMatchObject({ tool: 'grid_add_rows', summary: '1 行を足します', edits: [], rows: [{ name: 'x' }] });
    expect(grid.rows()).toHaveLength(4);
    const accepted = await run(agent, 'grid_add_rows', { rows: [{ cells: [] }, { cells: [] }], before: null, after: null });
    expect(accepted).toMatchObject({ ok: true, added: 2 });
    expect(requests[1]?.summary).toBe('2 行を足します');
  });

  it('空なら件数だけ返し、聞いている間に読み取り専用になったら「今は」と断る(2.2.0 の見直し R2-07 / R1-09)', async () => {
    const grid = fake();
    expect(await run(agentOf(grid.target), 'grid_add_rows', { rows: [], before: null, after: null })).toMatchObject({
      ok: true,
      added: 0,
      rowCounts: { shown: 4, total: 4, loading: false },
    });
    const agent = agentOf(grid.target, {
      confirm: () => {
        grid.insertRows.mockReturnValueOnce({ inserted: 0, rowKeys: [], skipped: [], marked: [], reason: 'readOnly' });
        return true;
      },
    });
    const output = await run(agent, 'grid_add_rows', { rows: [{ cells: [] }], before: null, after: null });
    expect(output.error).toContain('read-only now');
    expect(output.error).toContain('Nothing was added');
  });
});

describe('delete_rows(2.2.0)', () => {
  it('行を消し、消した行の見える値を返す(見つからない行・見えない値のある行は消さない)', async () => {
    const grid = fake({ filter: (row) => row.id !== 3 });
    const agent = agentOf(grid.target);
    const output = await run(agent, 'grid_delete_rows', { rowKeys: [2, '1', 3, 4, 2, 'x'] });
    expect(output).toMatchObject({ ok: true, deleted: 2, undoable: true, notFound: [3, 'x'] });
    expect(output.columns).toEqual(['name', 'price', 'status', 'total']);
    expect(output.rows).toEqual([
      { key: 2, cells: ['品 2', '200', '在庫あり', '400'] },
      { key: 1, cells: ['品 1', '100', '在庫あり', '200'] },
    ]);
    expect(output.skipped).toEqual([expect.objectContaining({ rowKey: 4, reason: 'hiddenColumns' })]);
    expect(grid.rows().map((row) => row.id)).toEqual([3, 4]);
  });

  it('上限・消せない表・読み込み中は消さない。空なら何もしない', async () => {
    const grid = fake();
    const agent = agentOf(grid.target, { deleteRows: { maxRows: 1 } });
    expect((await run(agent, 'grid_delete_rows', { rowKeys: [1, 2] })).error).toContain('Delete up to 1 rows');
    // 空でも件数を返す(2.2.0 の見直し R2-07)。
    expect(await run(agent, 'grid_delete_rows', { rowKeys: [] })).toMatchObject({
      ok: true,
      deleted: 0,
      rowCounts: { shown: 4, total: 4, loading: false },
    });
    const off = fake({ caps: { deleteRows: false } });
    expect((await run(agentOf(off.target), 'grid_delete_rows', { rowKeys: [1] })).error).toContain('cannot be deleted');
    const locked = fake({ caps: { readOnly: true } });
    expect((await run(agentOf(locked.target), 'grid_delete_rows', { rowKeys: [1] })).error).toContain('Nothing was deleted');
    expect(grid.rows()).toHaveLength(4);
    // 聞いている間に読み取り専用になったら「今は」と断る(2.2.0 の見直し R1-09)。
    const later = fake();
    const agent2 = agentOf(later.target, {
      confirm: () => {
        later.deleteRows.mockReturnValueOnce({ deleted: 0, rows: [], skipped: [], reason: 'readOnly' });
        return true;
      },
    });
    const output = await run(agent2, 'grid_delete_rows', { rowKeys: [1] });
    expect(output.error).toContain('read-only now');
    expect(later.rows()).toHaveLength(4);
  });

  it('confirm には消す行のキーと見える値を渡し、聞く間に行が変わったら消さない', async () => {
    const grid = fake({ secret: false });
    const requests: GridAgentConfirmRequest[] = [];
    const agent = agentOf(grid.target, {
      confirm: (request) => {
        requests.push(request);
        return true;
      },
    });
    expect(await run(agent, 'grid_delete_rows', { rowKeys: [4] })).toMatchObject({ ok: true, deleted: 1 });
    expect(requests[0]).toMatchObject({
      tool: 'grid_delete_rows',
      summary: '1 行を消します',
      edits: [],
      rowKeys: [4],
      rows: [{ name: '品 4', price: '400', status: '在庫あり', total: '800' }],
    });
    // 確かめに出した行は消す前に読み直す(見えない列の値が変わっても消さない)。
    const moving = agentOf(grid.target, {
      confirm: () => {
        grid.edit(1, { secret: '後から' });
        return true;
      },
    });
    expect((await run(moving, 'grid_delete_rows', { rowKeys: [1] })).error).toContain('changed while the user was asked');
    expect(grid.rows().some((row) => row.id === 1)).toBe(true);
    const declined = agentOf(grid.target, { confirm: () => false });
    expect((await run(declined, 'grid_delete_rows', { rowKeys: [2] })).error).toContain('declined');
    expect(grid.rows().some((row) => row.id === 2)).toBe(true);
  });
});

// 追加(2.2.0 の実アプリの点検): 断りの文・行のキーがずれた後・同じキー・消した行の列。
describe('行を足す・消す道具の点検の直し(2.2.0)', () => {
  it('読み取り専用と、待てばよいとき(読み込み中・前の変更がまだ表に出ていない)を分けて断る(D3-03)', async () => {
    const locked = fake({ caps: { readOnly: true } });
    expect((await run(agentOf(locked.target), 'grid_delete_rows', { rowKeys: [1] })).error).toContain('read-only now');
    const loading = fake({ caps: { readOnly: true }, loadingAfterCapabilities: true });
    const waiting = await run(agentOf(loading.target), 'grid_add_rows', { rows: [{ cells: [] }], before: null, after: null });
    expect(waiting.error).toContain('not ready');
    expect(waiting.error).toContain('Try again in a moment');
    const busy = fake();
    busy.insertRows.mockReturnValueOnce({ inserted: 0, rowKeys: [], skipped: [], marked: [], reason: 'busy' });
    expect((await run(agentOf(busy.target), 'grid_add_rows', { rows: [{ cells: [] }], before: 1, after: null })).error).toContain(
      'does not show the previous change yet',
    );
  });

  it('使えない表は理由(サーバーから読む・ツリー・行のグループ)を言う(D3-09 / D4-06)', async () => {
    const add = async (caps: Partial<GridCapabilities>) =>
      (await run(agentOf(fake({ caps }).target), 'grid_add_rows', { rows: [{ cells: [] }], before: null, after: null })).error;
    const del = async (caps: Partial<GridCapabilities>) => (await run(agentOf(fake({ caps }).target), 'grid_delete_rows', { rowKeys: [1] })).error;
    expect(await add({ insertRows: false, serverSide: true })).toContain('loads its rows from a server');
    expect(await del({ deleteRows: false, serverSide: true })).toContain('loads its rows from a server');
    expect(await add({ insertRows: false, treeData: true })).toContain('it is a tree');
    expect(await add({ insertRows: false, rowGroups: true })).toContain('grouped now');
    expect(await del({ deleteRows: false, rowGroups: true })).toContain('deleting rows is off');
    expect(await add({ insertRows: false })).toContain('adding rows is off');
    // 本物の Claude の確かめ: get_view の allowed にも同じ理由を添える(作りで決まる理由だけ)。
    const allowed = async (caps: Partial<GridCapabilities>) =>
      (await run(agentOf(fake({ caps }).target), 'grid_get_view', {})).allowed as string[];
    expect(await allowed({ insertRows: false, treeData: true, deleteRows: false })).toEqual(
      expect.arrayContaining(['Adding rows: not available on this table (it is a tree).', 'Deleting rows: not available on this table (it is a tree).']),
    );
    expect(await allowed({ insertRows: false, rowGroups: true })).toContain('Adding rows: not available on this table (its rows are grouped now).');
    expect(await allowed({ insertRows: false })).toContain('Adding rows: not available on this table.');
  });

  it('引用符ごと書いたキーも中身で引く(書いたままのキーがあればそちらが先。本物の Claude の確かめ)', async () => {
    const grid = fake();
    const agent = agentOf(grid.target);
    expect(await run(agent, 'grid_add_rows', { rows: [{ cells: [] }], before: null, after: '"2"' })).toMatchObject({ added: 1 });
    expect(grid.rows().map((row) => row.id)).toEqual([1, 2, 100, 3, 4]);
    expect(await run(agent, 'grid_delete_rows', { rowKeys: ['"3"'] })).toMatchObject({ deleted: 1 });
    expect(grid.rows().map((row) => row.id)).toEqual([1, 2, 100, 4]);
    expect((await run(agent, 'grid_add_rows', { rows: [{ cells: [] }], before: '"77"', after: null })).error).toContain(
      'not in the current view',
    );
  });

  it('キーが行の位置の表では、位置を指定して足した・消した後は読み直すまで行のキーを受けない(D3-01)', async () => {
    const grid = fake({ caps: { stableRowKeys: false } });
    const agent = agentOf(grid.target, { readSelection: true });
    // 末尾に足してもキーはずれない。
    const tail = await run(agent, 'grid_add_rows', { rows: [{ cells: [] }], before: null, after: null });
    expect(tail.ok).toBe(true);
    expect(tail.keysNote).toBeUndefined();
    const added = await run(agent, 'grid_add_rows', { rows: [{ cells: [] }], before: null, after: 1 });
    expect(added).toMatchObject({ ok: true, added: 1 });
    expect(added.keysNote).toContain('new keys now');
    const blocked = await run(agent, 'grid_delete_rows', { rowKeys: [2] });
    expect(blocked.error).toContain('Read the rows again');
    expect(blocked.error).toContain('grid_read_rows, grid_find_rows, grid_read_selection or grid_get_view (activeCell)');
    expect(grid.rows().some((row) => row.id === 2)).toBe(true);
    expect((await run(agent, 'grid_set_notes', { notes: [{ rowKey: 1, column: 'name', text: 'x' }] })).error).toContain('Read the rows again');
    // index で動くのは今の表から引くので受ける。
    expect((await run(agent, 'grid_go_to_row', { rowKey: null, index: 0, column: null })).ok).toBe(true);
    // 読み直せば受ける。
    expect((await run(agent, 'grid_read_rows', { start: 0, count: 10, columns: null })).ok).toBe(true);
    const deleted = await run(agent, 'grid_delete_rows', { rowKeys: [2] });
    expect(deleted).toMatchObject({ ok: true, deleted: 1 });
    expect(deleted.keysNote).toContain('new keys now');
    // get_view では読み直したことにならない(read_rows / read_selection があるとき)。
    expect((await run(agent, 'grid_get_view', {})).ok).toBe(true);
    expect((await run(agent, 'grid_delete_rows', { rowKeys: [3] })).error).toContain('Read the rows again');
    expect((await run(agent, 'grid_read_selection', {})).ok).toBe(true);
    expect((await run(agent, 'grid_delete_rows', { rowKeys: [3] })).ok).toBe(true);
    // キーの変わらない表では止めない。
    const stable = fake();
    const agent2 = agentOf(stable.target);
    expect((await run(agent2, 'grid_add_rows', { rows: [{ cells: [] }], before: 1, after: null })).keysNote).toBeUndefined();
    expect((await run(agent2, 'grid_delete_rows', { rowKeys: [2] })).ok).toBe(true);
  });

  it('同じキーは 1 つに数え、消した行の列は read_rows と同じ(画面に無いグループの列も入る)', async () => {
    const grid = fake({ offScreen: ['status'] });
    const agent = agentOf(grid.target, { deleteRows: { maxRows: 1 } });
    const output = await run(agent, 'grid_delete_rows', { rowKeys: [1, 1] });
    expect(output).toMatchObject({ ok: true, deleted: 1 });
    expect(output.columns).toEqual(['name', 'price', 'status', 'total']);
    expect(output.rows).toEqual([{ key: 1, cells: ['品 1', '100', '在庫あり', '200'] }]);
  });
});