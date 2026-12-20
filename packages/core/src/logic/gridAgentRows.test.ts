// 追加(2.2.0 / エージェントの道具を広げる): read_rows の木の形とグループの道筋、read_changes、revert_changes、select_rows、
//   get_view の行の選択を、状態を持つハンドルの偽物で確かめます(本物のグリッドでは React 版の ai/gridAgentTools.integration.test.tsx)。
// @vitest-environment jsdom
import { describe, it, expect, vi } from 'vitest';
import { createGridAgentTools, type GridAgentConfirmRequest, type GridAgentTarget } from './gridAgentTools';
import type {
  GridCapabilities,
  GridChanges,
  GridColumn,
  GridExportOptions,
  GridGroupRow,
  GridRowKey,
  GridState,
  RowSelectionModel,
} from '../model/gridTypes.unbound';

type Row = { id: number; name: string; price: number; status: string; secret: string };
const columns: GridColumn<Row>[] = [
  { key: 'name', title: '名前', width: 120, filterType: 'text' },
  { key: 'price', title: '価格', width: 100, filterType: 'number' },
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
  { key: 'secret', title: '秘密', width: 100, filterType: 'text' },
];
const COLUMN_KEYS = ['name', 'price', 'status', 'secret'] as const;

const ROWS: Row[] = [1, 2, 3, 4, 5, 6].map((id) => ({
  id,
  name: `品 ${id}`,
  price: id * 100,
  status: 'a',
  secret: `秘 ${id}`,
}));
// ツリーの深さ: 1 → 2 → 3、1 → 4、5 → 6(5 は閉じている)。
const LEVELS = [0, 1, 2, 1, 0, 1];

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
  changeTracking: true,
  rowSelection: 'multiple',
  serverSide: false,
  readOnly: false,
  insertRows: false,
  deleteRows: false,
  cellNotes: false,
  editNotes: false,
  stableRowKeys: true,
  ...overrides,
});

type FakeOptions = {
  caps?: Partial<GridCapabilities> | undefined;
  tree?: boolean | undefined;
  groups?: GridGroupRow[] | undefined;
  // 今の表示に残す行のキー(絞り込み。省けばすべて)。
  view?: number[] | undefined;
  selection?: RowSelectionModel | undefined;
  // ツリーデータの表で、絞り込みに当たらず上に見せているだけの親(getExportData の treeMatched が false)。
  unmatched?: number[] | undefined;
};

const fake = (options: FakeOptions = {}) => {
  let rows: Row[] = ROWS.map((row) => ({ ...row }));
  const saved = new Map<number, Row>(ROWS.map((row) => [row.id, { ...row }]));
  let selection: RowSelectionModel = options.selection ?? { type: 'include', rowKeys: [] };
  const viewRows = () => rows.filter((row) => !options.view || options.view.includes(row.id));
  // ツリーデータの表で、閉じた親(state.closedTreeRows)の中の行を除いた行。
  const shownRows = () => {
    if (!options.tree) {
      return viewRows();
    }
    const closed = new Set<GridRowKey>(state.closedTreeRows ?? []);
    const shown: Row[] = [];
    let hiddenBelow: number | null = null;
    for (const row of viewRows()) {
      const level = LEVELS[row.id - 1] ?? 0;
      if (hiddenBelow !== null && level > hiddenBelow) {
        continue;
      }
      hiddenBelow = closed.has(row.id) ? level : null;
      shown.push(row);
    }
    return shown;
  };
  const text = (row: Row, key: (typeof COLUMN_KEYS)[number]) => String(row[key]);
  const getChanges = (): GridChanges<object> => {
    const changed = rows
      .filter((row) => saved.has(row.id))
      .map((row) => {
        const base = saved.get(row.id) as Row;
        const columnKeys = COLUMN_KEYS.filter((key) => base[key] !== row[key]);
        const original = { ...row };
        for (const key of columnKeys) {
          (original as Record<string, unknown>)[key] = base[key];
        }
        return { rowKey: row.id, row, original, columnKeys: [...columnKeys] };
      })
      .filter((entry) => entry.columnKeys.length > 0);
    const added = rows.filter((row) => !saved.has(row.id)).map((row) => ({ rowKey: row.id, row }));
    const removed = Array.from(saved.values())
      .filter((row) => !rows.some((current) => current.id === row.id))
      .map((row) => ({ rowKey: row.id, row }));
    return {
      rows: changed,
      rowCount: changed.length,
      cellCount: changed.reduce((sum, entry) => sum + entry.columnKeys.length, 0),
      added,
      removed,
      addedCount: added.length,
      removedCount: removed.length,
    };
  };
  const revertChanges = vi.fn((keys?: readonly GridRowKey[]) => {
    const wanted = (key: number) => keys === undefined || keys.includes(key);
    rows = rows
      .filter((row) => saved.has(row.id) || !wanted(row.id))
      .map((row) => (wanted(row.id) ? { ...(saved.get(row.id) as Row) } : row));
    for (const row of saved.values()) {
      if (wanted(row.id) && !rows.some((current) => current.id === row.id)) {
        rows.push({ ...row });
      }
    }
    rows.sort((a, b) => a.id - b.id);
  });
  const setRowSelection = vi.fn((model: RowSelectionModel) => {
    selection = { type: model.type, rowKeys: [...model.rowKeys] };
  });
  const getExportData = vi.fn((exportOptions?: GridExportOptions) => {
    const all = viewRows();
    const from = exportOptions?.rows?.start ?? 0;
    const to = exportOptions?.rows ? from + exportOptions.rows.count : all.length;
    const picked = all.slice(from, to);
    return {
      columns: COLUMN_KEYS.map((key) => ({ key, title: key })),
      rows: picked.map((row) => COLUMN_KEYS.map((key) => ({ value: row[key], text: text(row, key) }))),
      ...(exportOptions?.includeRowKeys ? { rowKeys: picked.map((row) => row.id) } : {}),
      ...(options.tree ? { treeLevels: picked.map((row) => LEVELS[row.id - 1] ?? 0) } : {}),
      ...(options.unmatched ? { treeMatched: picked.map((row) => !options.unmatched?.includes(row.id)) } : {}),
    };
  });
  const state: GridState = {
    version: 2,
    columnWidths: {},
    filters: { globalText: '', columnFilters: {} },
    sort: [],
    ...(options.tree ? { closedTreeRows: [5] } : {}),
  };
  const target: GridAgentTarget = {
    getState: () => state,
    applyState: vi.fn(),
    getRowCounts: () => ({ shown: viewRows().length, total: rows.length, loading: false }),
    // 表に出ている行(閉じた親の中の行は出ない = 本物のハンドルと同じ。エクスポートはすべて開いた並び)。
    getRowKey: (index) => shownRows()[index]?.id ?? null,
    getViewRowIndex: (key) => shownRows().findIndex((row) => row.id === key),
    getColIndex: (key) => COLUMN_KEYS.indexOf(key as (typeof COLUMN_KEYS)[number]),
    getActiveCell: () => null,
    getSelection: () => null,
    // ツリーデータの表では、その行の上の閉じた親を開く(本物の revealRow と同じ)。
    revealRow: vi.fn((key: GridRowKey) => {
      if (!options.tree || !state.closedTreeRows) {
        return;
      }
      const all = viewRows();
      const index = all.findIndex((row) => row.id === key);
      let level = LEVELS[(all[index]?.id ?? 0) - 1] ?? 0;
      for (let at = index - 1; at >= 0 && level > 0; at -= 1) {
        const above = all[at] as Row;
        const aboveLevel = LEVELS[above.id - 1] ?? 0;
        if (aboveLevel < level) {
          state.closedTreeRows = state.closedTreeRows.filter((closedKey) => closedKey !== above.id);
          level = aboveLevel;
        }
      }
    }),
    scrollToRow: vi.fn(),
    // ツリーデータの表の開閉(閉じた親の一覧 = state.closedTreeRows を書き換える)。
    setTreeRowOpen: vi.fn((key: GridRowKey, open: boolean) => {
      const closed = new Set<GridRowKey>(state.closedTreeRows ?? []);
      if (open) {
        closed.delete(key);
      } else {
        closed.add(key);
      }
      state.closedTreeRows = Array.from(closed);
    }),
    expandAllTreeRows: vi.fn(() => {
      state.closedTreeRows = [];
    }),
    collapseAllTreeRows: vi.fn(),
    getExportData,
    setCellValues: vi.fn(() => ({ written: 0, skipped: [], marked: [] })),
    getCapabilities: () => capabilities(options.caps),
    ...(options.groups ? { getGroupRows: () => options.groups as GridGroupRow[] } : {}),
    getChanges,
    revertChanges,
    getRowSelection: () => selection,
    setRowSelection,
    getSelectedRowCount: () =>
      selection.type === 'include' ? selection.rowKeys.length : rows.length - selection.rowKeys.length,
    selectAllRows: vi.fn(() => {
      selection = { type: 'exclude', rowKeys: [] };
    }),
    clearRowSelection: vi.fn(() => {
      selection = { type: 'include', rowKeys: [] };
    }),
  };
  return {
    target,
    revertChanges,
    setRowSelection,
    getExportData,
    selection: () => selection,
    rows: () => rows,
    edit: (id: number, patch: Partial<Row>) => {
      rows = rows.map((row) => (row.id === id ? { ...row, ...patch } : row));
    },
    add: (row: Row) => {
      rows = [...rows, row];
    },
    remove: (id: number) => {
      rows = rows.filter((row) => row.id !== id);
    },
  };
};

const agentOf = (
  target: GridAgentTarget,
  extra: Partial<Parameters<typeof createGridAgentTools<Row>>[0]> = {},
) =>
  createGridAgentTools<Row>({
    grid: () => target,
    columns,
    columnHints: { secret: false },
    readRows: true,
    editCells: true,
    ...extra,
  });

const group = (groupKey: string, columnKey: string, label: string, level: number, leafCount: number): GridGroupRow => ({
  kind: 'group',
  groupKey,
  columnKey,
  value: label,
  label,
  level,
  leafCount,
  aggregates: {},
});

describe('read_rows の木の形とグループの道筋(2.2.0 / AT3-11)', () => {
  it('ツリーデータの行に深さ・親・子の有無・開閉を付ける', async () => {
    const grid = fake({ tree: true, caps: { treeData: true } });
    const agent = agentOf(grid.target);
    const output = (await agent.execute('grid_read_rows', { start: 0, count: 6, columns: ['name'] })) as unknown as {
      rows: { key: number; tree: unknown }[];
    };
    expect(output.rows.map((row) => [row.key, row.tree])).toEqual([
      [1, { level: 0, parent: null, children: true, open: true }],
      [2, { level: 1, parent: 1, children: true, open: true }],
      [3, { level: 2, parent: 2, children: false }],
      [4, { level: 1, parent: 1, children: false }],
      [5, { level: 0, parent: null, children: true, open: false }],
      [6, { level: 1, parent: 5, children: false }],
    ]);
  });

  it('start より前の親を遡って探し、最後の行の子の有無は 1 行多く読んで決める', async () => {
    const grid = fake({ tree: true, caps: { treeData: true } });
    const agent = agentOf(grid.target);
    const middle = (await agent.execute('grid_read_rows', { start: 2, count: 2, columns: ['name'] })) as unknown as {
      rows: { key: number; tree: unknown }[];
    };
    expect(middle.rows.map((row) => [row.key, row.tree])).toEqual([
      [3, { level: 2, parent: 2, children: false }],
      [4, { level: 1, parent: 1, children: false }],
    ]);
    const edge = (await agent.execute('grid_read_rows', { start: 1, count: 1, columns: ['name'] })) as unknown as {
      rows: { key: number; tree: unknown }[];
    };
    expect(edge.rows[0]?.tree).toEqual({ level: 1, parent: 1, children: true, open: true });
  });

  it('本物の Claude での確かめ(2.2.0): 絞り込んだツリーで親として見せているだけの行に matched: false、件数に添え書き', async () => {
    const grid = fake({ tree: true, caps: { treeData: true }, view: [1, 2, 3], unmatched: [1, 2] });
    grid.target.getState().filters.globalText = 'ねじ';
    const agent = agentOf(grid.target);
    const output = (await agent.execute('grid_read_rows', { start: 0, count: 3, columns: ['name'] })) as unknown as {
      rows: { key: number; tree: unknown }[];
    };
    expect(output.rows.map((row) => [row.key, row.tree])).toEqual([
      [1, { level: 0, parent: null, children: true, open: true, matched: false }],
      [2, { level: 1, parent: 1, children: true, open: true, matched: false }],
      [3, { level: 2, parent: 2, children: false }],
    ]);
    const view = (await agent.execute('grid_get_view', {})) as { rowCountsNote?: string };
    expect(view.rowCountsNote).toContain('rowCounts.shown counts only the rows that match the filters');
    expect(view.rowCountsNote).toContain('"matched": false');
    // 絞り込んでいない表には添えない。
    grid.target.getState().filters.globalText = '';
    expect(((await agent.execute('grid_get_view', {})) as { rowCountsNote?: string }).rowCountsNote).toBeUndefined();
  });

  it('行のグループの表は行ごとにグループの道筋(AI に見せない列でまとめたグループは出さない)', async () => {
    const groups = [
      group('r:関東', 'name', '関東', 0, 3),
      group('r:関東/c:東京', 'price', '東京', 1, 2),
      group('r:関東/c:横浜', 'price', '横浜', 1, 1),
      group('r:関西', 'name', '関西', 0, 2),
      group('s:x', 'secret', '極秘', 0, 1),
    ];
    const grid = fake({ groups, caps: { rowGroups: true } });
    const agent = agentOf(grid.target);
    const output = (await agent.execute('grid_read_rows', { start: 1, count: 5, columns: ['name'] })) as unknown as {
      rows: { key: number; group?: string }[];
    };
    expect(output.rows.map((row) => [row.key, row.group ?? null])).toEqual([
      [2, '関東 › 東京'],
      [3, '関東 › 横浜'],
      [4, '関西'],
      [5, '関西'],
      [6, null],
    ]);
  });
});

describe('read_changes(2.2.0)', () => {
  it('変えたセルの保存済みの値と今の値、足した行と消した行を返し、見せない列は数だけ', async () => {
    const grid = fake();
    grid.edit(2, { name: '新しい名前', price: 250 });
    grid.edit(1, { status: 'b' });
    grid.edit(3, { secret: '漏れてはいけない' });
    grid.add({ id: 7, name: '足した品', price: 700, status: 'a', secret: '足した秘' });
    grid.remove(6);
    const agent = agentOf(grid.target);
    const output = await agent.execute('grid_read_changes', { start: 0, count: 10 });
    expect(output).toEqual({
      ok: true,
      unsaved: { rows: 3, cells: 4, added: 1, removed: 1 },
      start: 0,
      changed: [
        { key: 1, cells: [{ column: 'status', saved: '在庫あり', now: '品切れ' }] },
        {
          key: 2,
          cells: [
            { column: 'name', saved: '品 2', now: '新しい名前' },
            { column: 'price', saved: '200', now: '250' },
          ],
        },
        { key: 3, cells: [], hiddenCells: 1 },
      ],
      more: false,
      columns: ['name', 'price', 'status'],
      added: [{ key: 7, cells: ['足した品', '700', '在庫あり'] }],
      removed: [{ key: 6, cells: ['品 6', '600', '在庫あり'] }],
    });
    expect(JSON.stringify(output)).not.toContain('秘');
  });

  it('start と count で変えた行を区切り、続きを more で知らせる', async () => {
    const grid = fake();
    grid.edit(1, { name: 'x' });
    grid.edit(2, { name: 'y' });
    grid.edit(4, { name: 'z' });
    const agent = agentOf(grid.target);
    const output = (await agent.execute('grid_read_changes', { start: 1, count: 1 })) as unknown as {
      changed: { key: number }[];
      more: boolean;
    };
    expect(output.changed.map((row) => row.key)).toEqual([2]);
    expect(output.more).toBe(true);
  });

  it('変更の追跡が無い表では断る', async () => {
    const grid = fake({ caps: { changeTracking: false } });
    const agent = agentOf(grid.target);
    expect(await agent.execute('grid_read_changes', { start: 0, count: 10 })).toMatchObject({
      ok: false,
      error: expect.stringContaining('trackChanges'),
    });
  });

  it('read_rows を許さないと出さない(行のデータが渡るため)', () => {
    const grid = fake();
    const agent = createGridAgentTools<Row>({ grid: () => grid.target, columns, editCells: true });
    expect(agent.definitions.some((tool) => tool.name === 'grid_read_changes')).toBe(false);
  });
});

describe('revert_changes(2.2.0)', () => {
  it('確認を通して戻し、見せない列に変更のある行は戻さない', async () => {
    const grid = fake();
    grid.edit(2, { name: '新しい名前', price: 250 });
    grid.edit(3, { secret: '漏れてはいけない' });
    grid.add({ id: 7, name: '足した品', price: 700, status: 'a', secret: '' });
    const requests: GridAgentConfirmRequest[] = [];
    const agent = agentOf(grid.target, {
      confirm: (request) => {
        requests.push(request);
        return true;
      },
    });
    const output = await agent.execute('grid_revert_changes', { rowKeys: null });
    expect(requests).toHaveLength(1);
    expect(requests[0]).toMatchObject({
      tool: 'grid_revert_changes',
      summary: '2 行の未保存の変更を元に戻します',
      rowKeys: [2, 7],
      edits: [
        { rowKey: 2, columnKey: 'name', value: '品 2' },
        { rowKey: 2, columnKey: 'price', value: 200 },
      ],
    });
    // 見せない列に変更のある行(3)を外すので、キーを渡して戻す。
    expect(grid.revertChanges).toHaveBeenCalledWith([2, 7]);
    expect(output).toMatchObject({
      ok: true,
      reverted: 2,
      unsaved: { rows: 1, cells: 1, added: 0, removed: 0 },
      skipped: [{ rowKey: 3, reason: 'hiddenColumns' }],
      undoable: true,
    });
    expect(grid.rows().find((row) => row.id === 2)?.name).toBe('品 2');
    expect(grid.rows().some((row) => row.id === 7)).toBe(false);
  });

  it('すべて戻せるときは引数なしで呼び、数のキーを文字で書いても受け、変更の無いキーは unchanged', async () => {
    const grid = fake();
    grid.edit(1, { name: 'x' });
    grid.remove(6);
    const agent = agentOf(grid.target);
    expect(await agent.execute('grid_revert_changes', { rowKeys: ['6', 4] })).toMatchObject({
      ok: true,
      reverted: 1,
      unchanged: [4],
    });
    expect(grid.revertChanges).toHaveBeenLastCalledWith([6]);
    expect(grid.rows().some((row) => row.id === 6)).toBe(true);
    await agent.execute('grid_revert_changes', { rowKeys: null });
    expect(grid.revertChanges).toHaveBeenLastCalledWith(undefined);
    expect(grid.target.getChanges?.().rowCount).toBe(0);
  });

  it('断られたら戻さない・読み取り専用の間と変更の追跡が無い表では断る', async () => {
    const grid = fake();
    grid.edit(1, { name: 'x' });
    const declined = agentOf(grid.target, { confirm: () => false });
    expect(await declined.execute('grid_revert_changes', { rowKeys: null })).toMatchObject({ ok: false });
    expect(grid.revertChanges).not.toHaveBeenCalled();
    const locked = fake({ caps: { readOnly: true } });
    locked.edit(1, { name: 'x' });
    expect(await agentOf(locked.target).execute('grid_revert_changes', { rowKeys: null })).toMatchObject({
      ok: false,
      error: expect.stringContaining('read-only'),
    });
    const untracked = fake({ caps: { changeTracking: false } });
    expect(await agentOf(untracked.target).execute('grid_revert_changes', { rowKeys: null })).toMatchObject({ ok: false });
  });

  it('AI の側で止めたら確認の答えを待たずに返す', async () => {
    const grid = fake();
    grid.edit(1, { name: 'x' });
    const agent = agentOf(grid.target, { confirm: () => new Promise<boolean>(() => {}) });
    const controller = new AbortController();
    const pending = agent.execute('grid_revert_changes', { rowKeys: null }, { signal: controller.signal });
    await new Promise((resolve) => setTimeout(resolve, 0));
    controller.abort();
    expect(await pending).toMatchObject({ ok: false, error: expect.stringContaining('Stopped') });
    expect(grid.revertChanges).not.toHaveBeenCalled();
  });
});

// 追加(2.2.0 / 実アプリ 4 本の点検): docs/audits/2026-12-20-agent-tools-2/README.md の所見の直しです。
describe('実アプリの点検の修正(2.2.0 / 行)', () => {
  it('D1-03 / D2-05: 確認を待つ間に戻す変更の値が変わったら(人が打ち直した)何も戻さずに断る', async () => {
    const grid = fake();
    grid.edit(2, { name: '新しい名前' });
    const agent = agentOf(grid.target, {
      confirm: () => {
        // 同じセルを人が打ち直した(変えた列は同じで、値だけが違う)。
        grid.edit(2, { name: 'もっと新しい名前' });
        return true;
      },
    });
    expect(await agent.execute('grid_revert_changes', { rowKeys: null })).toMatchObject({ ok: false });
    expect(grid.revertChanges).not.toHaveBeenCalled();
    expect(grid.rows().find((row) => row.id === 2)?.name).toBe('もっと新しい名前');
  });

  it('D2-02: 閉じた親の中の行を開くと、親が開いて見えたことを変わったと数える', async () => {
    const grid = fake({ tree: true, caps: { treeData: true } });
    const agent = agentOf(grid.target);
    // 6 は閉じた 5 の子(子の無い行)。開くと 5 が開いて 6 が見える。
    expect(await agent.execute('grid_open_rows', { target: 'treeRows', open: true, keys: [6], column: null })).toMatchObject({
      ok: true,
      changed: 1,
      unchanged: [],
    });
    expect(grid.target.getState().closedTreeRows).toEqual([]);
    // もう見えている子の無い行は変わらない。
    expect(await agent.execute('grid_open_rows', { target: 'treeRows', open: true, keys: [6], column: null })).toMatchObject({
      changed: 0,
      unchanged: [6],
    });
  });

  it('D3-04: 行のグループにまとめて画面で隠れた列も、名前で読める', async () => {
    const grid = fake({ caps: { rowGroups: true }, groups: [] });
    const target: GridAgentTarget = {
      ...grid.target,
      getColIndex: (key) => (key === 'status' ? -1 : COLUMN_KEYS.indexOf(key as (typeof COLUMN_KEYS)[number])),
    };
    const grouped = agentOf(target, {
      columns: columns.map((column) => (column.key === 'status' ? { ...column, rowGroup: true } : column)),
    });
    expect(await grouped.execute('grid_read_rows', { start: 0, count: 1, columns: ['status'] })).toMatchObject({ ok: true });
    // まとめに使っていない隠れた列は今までどおり断る。
    expect(await agentOf(target).execute('grid_read_rows', { start: 0, count: 1, columns: ['status'] })).toMatchObject({
      ok: false,
      error: expect.stringContaining('hidden'),
    });
  });
});

describe('select_rows と get_view の行の選択(2.2.0)', () => {
  // 行のチェックボックスの道具は allowRowSelection で許したときだけ(2.2.0 の別視点のレビュー R2-11)。
  const selectAgentOf = (target: GridAgentTarget, extra: Partial<Parameters<typeof createGridAgentTools<Row>>[0]> = {}) =>
    agentOf(target, { allowRowSelection: true, ...extra });
  it('set / add / remove / none でチェックを変え、get_view が数とキーを返す', async () => {
    const grid = fake();
    const agent = selectAgentOf(grid.target);
    expect(await agent.execute('grid_select_rows', { action: 'set', keys: [1, 2] })).toEqual({ ok: true, selected: 2 });
    expect(await agent.execute('grid_select_rows', { action: 'add', keys: ['3', 1] })).toEqual({
      ok: true,
      selected: 3,
      unchanged: [1],
    });
    expect(grid.selection()).toEqual({ type: 'include', rowKeys: [1, 2, 3] });
    expect(await agent.execute('grid_select_rows', { action: 'remove', keys: [2, 5, 9] })).toEqual({
      ok: true,
      selected: 2,
      unchanged: [5],
      notFound: [9],
    });
    const view = (await agent.execute('grid_get_view', {})) as unknown as { view: { rowSelection: unknown } };
    expect(view.view.rowSelection).toEqual({ mode: 'multiple', selected: 2, keys: [1, 3] });
    expect(await agent.execute('grid_select_rows', { action: 'none', keys: null })).toEqual({ ok: true, selected: 0 });
  });

  // 変更(実アプリの点検 D1-08 / D2-04): 絞り込み中の "all" は、絞り込みに残る行だけを選ぶ(置き換え。前に選んだほかの行は外す)。
  it('"all" は絞り込みが無ければ全選択、あれば絞り込みに残る行だけに置き換える', async () => {
    const plain = fake();
    await selectAgentOf(plain.target).execute('grid_select_rows', { action: 'all', keys: null });
    expect(plain.target.selectAllRows).toHaveBeenCalled();
    expect(plain.selection()).toEqual({ type: 'exclude', rowKeys: [] });

    const filtered = fake({ view: [2, 4], selection: { type: 'include', rowKeys: [1] } });
    expect(await selectAgentOf(filtered.target).execute('grid_select_rows', { action: 'all', keys: null })).toEqual({
      ok: true,
      selected: 2,
    });
    expect(filtered.target.selectAllRows).not.toHaveBeenCalled();
    expect(filtered.selection()).toEqual({ type: 'include', rowKeys: [2, 4] });
  });

  it('絞り込んだツリーの "all" は、上に見せているだけの親を選ばない(D2-04)', async () => {
    const grid = fake({ tree: true, view: [1, 2, 3], unmatched: [1, 2] });
    expect(await selectAgentOf(grid.target).execute('grid_select_rows', { action: 'all', keys: null })).toEqual({
      ok: true,
      selected: 1,
    });
    expect(grid.selection()).toEqual({ type: 'include', rowKeys: [3] });
  });

  it('serverSide の表は絞り込み中の "all" を断り、絞り込みが無ければ全選択(D4-04)', async () => {
    const grid = fake({ caps: { serverSide: true }, view: [2, 4] });
    grid.target.getState().filters.globalText = '東';
    const refused = await selectAgentOf(grid.target).execute('grid_select_rows', { action: 'all', keys: null });
    expect(refused).toMatchObject({ ok: false });
    expect((refused as { error: string }).error).toContain('server');
    expect(grid.target.selectAllRows).not.toHaveBeenCalled();
    expect(grid.setRowSelection).not.toHaveBeenCalled();

    const plain = fake({ caps: { serverSide: true } });
    expect(await selectAgentOf(plain.target).execute('grid_select_rows', { action: 'all', keys: null })).toMatchObject({
      ok: true,
    });
    expect(plain.target.selectAllRows).toHaveBeenCalled();
  });

  it('"all" / "none" にキーを添えると断る(D4-06)', async () => {
    const grid = fake();
    const agent = selectAgentOf(grid.target);
    expect(await agent.execute('grid_select_rows', { action: 'all', keys: [1] })).toMatchObject({ ok: false });
    expect(await agent.execute('grid_select_rows', { action: 'none', keys: [1] })).toMatchObject({ ok: false });
    expect(grid.target.selectAllRows).not.toHaveBeenCalled();
    expect(grid.target.clearRowSelection).not.toHaveBeenCalled();
    // 空の配列は null と同じ。
    expect(await agent.execute('grid_select_rows', { action: 'none', keys: [] })).toEqual({ ok: true, selected: 0 });
  });

  it('全選択(exclude)の表では除いたキーを足し引きする', async () => {
    const grid = fake({ selection: { type: 'exclude', rowKeys: [3] } });
    const agent = selectAgentOf(grid.target);
    expect(await agent.execute('grid_select_rows', { action: 'remove', keys: [1, 3] })).toEqual({
      ok: true,
      selected: 4,
      unchanged: [3],
    });
    expect(grid.selection()).toEqual({ type: 'exclude', rowKeys: [3, 1] });
    await agent.execute('grid_select_rows', { action: 'add', keys: [3] });
    expect(grid.selection()).toEqual({ type: 'exclude', rowKeys: [1] });
    const view = (await agent.execute('grid_get_view', {})) as unknown as { view: { rowSelection: unknown } };
    expect(view.view.rowSelection).toEqual({ mode: 'multiple', selected: 5, allExcept: [1] });
  });

  it('1 行だけの表は 1 つのキーだけ(add も置き換え)、"all" は断る', async () => {
    const grid = fake({ caps: { rowSelection: 'single' } });
    const agent = selectAgentOf(grid.target);
    expect(await agent.execute('grid_select_rows', { action: 'set', keys: [1, 2] })).toMatchObject({ ok: false });
    expect(await agent.execute('grid_select_rows', { action: 'all', keys: null })).toMatchObject({ ok: false });
    await agent.execute('grid_select_rows', { action: 'set', keys: [3] });
    await agent.execute('grid_select_rows', { action: 'add', keys: [4] });
    expect(grid.selection()).toEqual({ type: 'include', rowKeys: [4] });
  });

  it('渡したキーがどれも無ければ変えない・行の選択の無い表では断る・キーを見せない道具だけなら出さない', async () => {
    const grid = fake({ selection: { type: 'include', rowKeys: [1] } });
    const agent = selectAgentOf(grid.target);
    expect(await agent.execute('grid_select_rows', { action: 'set', keys: [99] })).toMatchObject({ ok: false });
    expect(grid.selection()).toEqual({ type: 'include', rowKeys: [1] });
    const off = fake({ caps: { rowSelection: false } });
    expect(await selectAgentOf(off.target).execute('grid_select_rows', { action: 'none', keys: null })).toMatchObject({
      ok: false,
      error: expect.stringContaining('row selection'),
    });
    const viewOnly = createGridAgentTools<Row>({ grid: () => grid.target, columns });
    expect(viewOnly.definitions.some((tool) => tool.name === 'grid_select_rows')).toBe(false);
    const view = (await viewOnly.execute('grid_get_view', {})) as unknown as { view: { rowSelection: unknown } };
    // キーを見せない道具だけのときは数だけ。
    expect(view.view.rowSelection).toEqual({ mode: 'multiple', selected: 1 });
  });

  it('allowRowSelection を許さなければ出さない(行を読む道具を許しても)', () => {
    const grid = fake();
    expect(agentOf(grid.target).definitions.some((tool) => tool.name === 'grid_select_rows')).toBe(false);
  });

  it('キーを見せない道具だけで許すと "all" / "none" だけ(キーは断る)', async () => {
    const grid = fake({ selection: { type: 'include', rowKeys: [1] } });
    const tools = createGridAgentTools<Row>({ grid: () => grid.target, columns, allowRowSelection: true });
    const definition = tools.definitions.find((tool) => tool.name === 'grid_select_rows');
    expect(JSON.stringify(definition?.inputSchema)).toContain('"enum":["all","none"]');
    expect(definition?.description).not.toContain('read_rows');
    expect(await tools.execute('grid_select_rows', { action: 'set', keys: [2] })).toMatchObject({ ok: false });
    expect(await tools.execute('grid_select_rows', { action: 'none', keys: [2] })).toMatchObject({
      ok: false,
      error: expect.stringContaining('keys null'),
    });
    expect(grid.selection()).toEqual({ type: 'include', rowKeys: [1] });
    expect(await tools.execute('grid_select_rows', { action: 'none', keys: null })).toEqual({ ok: true, selected: 0 });
  });

  it('全選択の表で閉じた親の中の行も外す(開いてから引く。R1-06)', async () => {
    const grid = fake({ tree: true, caps: { treeData: true }, selection: { type: 'exclude', rowKeys: [] } });
    const agent = selectAgentOf(grid.target);
    expect(await agent.execute('grid_select_rows', { action: 'remove', keys: [6] })).toEqual({ ok: true, selected: 5 });
    expect(grid.target.revealRow).toHaveBeenCalledWith(6);
    expect(grid.selection()).toEqual({ type: 'exclude', rowKeys: [6] });
  });
});