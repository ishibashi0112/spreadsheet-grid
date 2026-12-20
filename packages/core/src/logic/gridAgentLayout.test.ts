// 追加(2.2.0 / エージェントの道具を広げる): get_view のページ・開閉・列の並び、set_page、open_rows、set_view の列の固定と並びを、
//   状態を持つハンドルの偽物で確かめます(本物のグリッドでは React 版の ai/gridAgentTools.integration.test.tsx)。
// @vitest-environment jsdom
import { describe, it, expect, vi } from 'vitest';
import { createGridAgentTools, type GridAgentTarget, type GridAgentTools } from './gridAgentTools';
import { listAgentGroups, matchAgentGroups, readAgentColumnLayout } from './gridAgentLayout';
import type {
  ColumnFilterValue,
  GridCapabilities,
  GridColumn,
  GridColumnGroup,
  GridColumnState,
  GridGroupRow,
  GridRowKey,
  GridState,
  GridStatePatch,
} from '../model/gridTypes.unbound';

type Row = { id: number; name: string; region: string; city: string; price: number; secret: string };
const columns: GridColumn<Row>[] = [
  { key: 'name', title: '名前', width: 120, filterType: 'text' },
  { key: 'region', title: '地方', width: 100, filterType: 'text' },
  { key: 'city', title: '都市', width: 100, filterType: 'text' },
  { key: 'price', title: '価格', width: 100, filterType: 'number' },
  { key: 'secret', title: '秘密', width: 100, filterType: 'text' },
];

const capabilities = (overrides: Partial<GridCapabilities> = {}): GridCapabilities => ({
  columnFilters: true,
  filterConditions: 1,
  advancedFilter: false,
  search: true,
  sort: true,
  pagination: true,
  treeData: true,
  rowGroups: true,
  detailRows: true,
  columnGroups: true,
  changeTracking: true,
  rowSelection: false,
  serverSide: false,
  readOnly: false,
  insertRows: false,
  deleteRows: false,
  cellNotes: false,
  editNotes: false,
  stableRowKeys: true,
  ...overrides,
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

// 行のグループ: 地方 › 都市(と、AI に見せない列 secret でまとめたグループ)。
const GROUPS: GridGroupRow[] = [
  group('r:関東', 'region', '関東', 0, 3),
  group('r:関東/c:東京', 'city', '東京', 1, 2),
  group('r:関東/c:横浜', 'city', '横浜', 1, 1),
  group('r:関西', 'region', '関西', 0, 2),
  group('r:関西/c:大阪', 'city', '大阪', 1, 2),
  group('s:x', 'secret', '極秘', 0, 1),
  group('s:x/c:東京', 'city', '東京', 1, 1),
];

// ツリーの親(子のある行): 1 → 2 → 4、1 → 3。
const TREE_PARENTS = new Set<GridRowKey>([1, 2]);
const ROW_KEYS: GridRowKey[] = [1, 2, 3, 4];
const COLUMN_GROUP_KEYS = new Set(['q1', 'q2']);
const columnGroups: GridColumnGroup[] = [
  { key: 'q1', title: '第 1 四半期', children: ['name', 'region'], collapsible: true },
  { key: 'q2', title: '第 2 四半期', children: ['city', { key: 'inner', title: '中', children: ['price'] }], collapsible: true },
  { key: 'hidden', title: '見せない', children: ['secret'], collapsible: true },
];

const PRICE_FILTER: ColumnFilterValue = {
  kind: 'number',
  raw: '>=100',
  parsed: { mode: 'comparison', operator: '>=', value: 100 },
};

type Harness = {
  target: GridAgentTarget;
  state: () => GridState;
  applyState: ReturnType<typeof vi.fn>;
  page: () => { page: number; pageSize: number };
  expanded: Set<GridRowKey>;
  collapsedGroups: Set<string>;
};

const statefulTarget = (caps: GridCapabilities = capabilities(), pageSizeFixed = false): Harness => {
  let page = 0;
  let pageSize = 20;
  const rowCount = 95;
  const closedTree = new Set<GridRowKey>([1, 2]);
  const closedColumnGroups = new Set<string>(['q2']);
  const collapsedGroups = new Set<string>(['r:関東', 'r:関東/c:東京']);
  const expanded = new Set<GridRowKey>();
  let state: GridState = {
    version: 2,
    columnWidths: {},
    filters: { globalText: '', columnFilters: { price: PRICE_FILTER } },
    sort: [],
    columns: columns.map((column) => ({ key: column.key })),
  };
  const applyState = vi.fn((patch: GridStatePatch) => {
    state = {
      ...state,
      ...(patch.sort ? { sort: patch.sort } : {}),
      ...(patch.columns ? { columns: patch.columns as GridColumnState[] } : {}),
      filters: { ...state.filters, ...(patch.filters ?? {}) },
    };
  });
  const target: GridAgentTarget = {
    getState: () => ({ ...state, closedTreeRows: Array.from(closedTree), closedColumnGroups: Array.from(closedColumnGroups) }),
    applyState,
    getRowCounts: () => ({ shown: rowCount, total: rowCount, loading: false }),
    getRowKey: (index) => ROW_KEYS[index] ?? null,
    getViewRowIndex: (key) => ROW_KEYS.indexOf(key),
    getColIndex: (key) => columns.findIndex((column) => column.key === key),
    getActiveCell: () => null,
    getSelection: () => null,
    revealRow: vi.fn(),
    scrollToRow: vi.fn(),
    getExportData: () => ({ columns: [], rows: [] }),
    setCellValues: vi.fn(() => ({ written: 0, skipped: [], marked: [] })),
    getCapabilities: () => caps,
    getPageInfo: () =>
      caps.pagination ? { page, pageCount: Math.ceil(rowCount / pageSize), pageSize, rowCount, firstRow: page * pageSize } : null,
    setPage: vi.fn((next: number) => {
      page = Math.min(Math.max(0, next), Math.ceil(rowCount / pageSize) - 1);
    }),
    setPageSize: vi.fn((next: number) => {
      if (!pageSizeFixed) {
        page = Math.floor((page * pageSize) / next);
        pageSize = next;
      }
    }),
    setTreeRowOpen: vi.fn((key: GridRowKey, open: boolean) => {
      if (TREE_PARENTS.has(key)) {
        if (open) {
          closedTree.delete(key);
        } else {
          closedTree.add(key);
        }
      }
    }),
    expandAllTreeRows: vi.fn(() => closedTree.clear()),
    collapseAllTreeRows: vi.fn(() => TREE_PARENTS.forEach((key) => closedTree.add(key))),
    getGroupRows: () => GROUPS.map((row) => ({ ...row, collapsed: collapsedGroups.has(row.groupKey) })),
    setGroupCollapsed: vi.fn((key: string, collapsed: boolean) => {
      if (collapsed) {
        collapsedGroups.add(key);
      } else {
        collapsedGroups.delete(key);
      }
    }),
    expandAllGroups: vi.fn(() => collapsedGroups.clear()),
    collapseAllGroups: vi.fn(() => GROUPS.forEach((row) => collapsedGroups.add(row.groupKey))),
    setDetailRowExpanded: vi.fn((key: GridRowKey, open: boolean) => {
      // 3 は展開できない行(isExpandable が false)。
      if (open && key !== 3) {
        expanded.add(key);
      } else if (!open) {
        expanded.delete(key);
      }
    }),
    getExpandedDetailRowKeys: () => Array.from(expanded),
    collapseAllDetailRows: vi.fn(() => expanded.clear()),
    setColumnGroupOpen: vi.fn((key: string, open: boolean) => {
      if (COLUMN_GROUP_KEYS.has(key)) {
        if (open) {
          closedColumnGroups.delete(key);
        } else {
          closedColumnGroups.add(key);
        }
      }
    }),
    getChanges: () => ({ rows: [], rowCount: 2, cellCount: 3 }),
  };
  return {
    target,
    state: () => target.getState(),
    applyState,
    page: () => ({ page, pageSize }),
    expanded,
    collapsedGroups,
  };
};

const toolsFor = (target: GridAgentTarget, extra: Partial<Parameters<typeof createGridAgentTools<Row>>[0]> = {}): GridAgentTools =>
  createGridAgentTools<Row>({ grid: () => target, columns, columnHints: { secret: false }, readRows: true, ...extra });

const call = async (tools: GridAgentTools, name: string, input: unknown): Promise<Record<string, unknown>> => {
  const tool = tools.tools.find((item) => item.name === name);
  if (!tool) {
    throw new Error(`no tool ${name}`);
  }
  return (await tool.execute(input)) as Record<string, unknown>;
};

const viewOf = async (tools: GridAgentTools) => (await call(tools, 'grid_get_view', {})) as Record<string, unknown> & {
  view: Record<string, unknown>;
  allowed: string[];
};

const refine = (extra: Record<string, unknown> = {}) => ({
  mode: 'refine',
  filters: [],
  sort: null,
  search: null,
  hide: [],
  show: [],
  ...extra,
});

describe('get_view のページ・開閉・列の並び・未保存の変更(2.2.0)', () => {
  it('表にある機能だけを view に出す', async () => {
    const h = statefulTarget();
    const result = await viewOf(toolsFor(h.target, { columnGroups }));
    expect(result.view.page).toEqual({ page: 1, pageCount: 5, pageSize: 20, rows: 95 });
    // 絞り込み中(price の条件)は、閉じた行の数を絞り込みの無い表の数として言わない(R1-01)。
    expect(result.view.treeRows).toEqual({ closed: null, note: expect.stringContaining('filtered') });
    expect(result.view.detailRows).toEqual({ open: 0 });
    expect(result.view.unsavedChanges).toEqual({ rows: 2, cells: 3 });
    // AI に見せない列(secret)でまとめたグループと、その中のグループは出さない。
    expect(result.view.rowGroups).toEqual({
      groups: [
        { path: '関東', column: 'region', rows: 3, open: false },
        { path: '関東 › 東京', column: 'city', rows: 2, open: false },
        { path: '関東 › 横浜', column: 'city', rows: 1, open: true },
        { path: '関西', column: 'region', rows: 2, open: true },
        { path: '関西 › 大阪', column: 'city', rows: 2, open: true },
      ],
    });
    // 列のグループは外を先に。見せる列の無いグループ(hidden)は出さない。
    expect(result.view.columnGroups).toEqual([
      { key: 'q1', title: '第 1 四半期', open: true },
      { key: 'q2', title: '第 2 四半期', open: false },
    ]);
    // 列の並べ替えを許していないときは、固定した列が無ければ出さない。
    expect(result.view.columnLayout).toBeUndefined();
    expect(result.allowed).toContain('Column order and pinning: not allowed.');
  });

  it('絞り込みの無い表では閉じたツリーの行の数を言う', async () => {
    const h = statefulTarget();
    h.target.applyState({ filters: { globalText: '', columnFilters: {} } });
    expect((await viewOf(toolsFor(h.target))).view.treeRows).toEqual({ closed: 2 });
  });

  it('表で使えない絞り込み・並べ替え・検索は「not available」と言い、set_view は使わない(R1-02)', async () => {
    const h = statefulTarget(capabilities({ columnFilters: false, sort: false, search: false }));
    const tools = toolsFor(h.target, { columnHints: {} });
    const result = await viewOf(tools);
    expect(result.allowed.filter((line) => line.includes('not available on this table'))).toHaveLength(3);
    const output = await call(
      tools,
      'grid_set_view',
      refine({ mode: 'replace', filters: [{ column: 'name', op: 'contains', value: 'a', values: null, to: null, join: null }] }),
    );
    // 使えない条件は使わなかった理由(dropped)で返し、表は変えない(allowFilter: false と同じ形)。
    expect(output).toMatchObject({ ok: true, changed: false, dropped: [expect.any(String)] });
    expect(h.applyState).not.toHaveBeenCalled();
  });

  it('列のグループの定義を渡さないときは、閉じたグループのキーだけ', async () => {
    const h = statefulTarget();
    const result = await viewOf(toolsFor(h.target));
    expect(result.view.columnGroups).toEqual({ closed: ['q2'] });
  });

  it('無い機能は出さない', async () => {
    const h = statefulTarget(
      capabilities({ pagination: false, treeData: false, rowGroups: false, detailRows: false, columnGroups: false, changeTracking: false }),
    );
    const result = await viewOf(toolsFor(h.target));
    for (const key of ['page', 'treeRows', 'rowGroups', 'detailRows', 'columnGroups', 'unsavedChanges', 'columnLayout']) {
      expect(result.view).not.toHaveProperty(key);
    }
  });

  it('allowColumnLayout のときは列の並びと固定(AI に見せる列だけ)', async () => {
    const h = statefulTarget();
    h.target.applyState({ columns: [{ key: 'name', pinned: 'left' }, { key: 'region' }, { key: 'city' }, { key: 'secret', pinned: 'right' }, { key: 'price', pinned: 'right' }] });
    const result = await viewOf(toolsFor(h.target, { allowColumnLayout: true }));
    expect(result.view.columnLayout).toEqual({
      order: ['name', 'region', 'city', 'price'],
      pinnedLeft: ['name'],
      pinnedRight: ['price'],
    });
    // 変更(実アプリの点検 D1-04): 列のグループのある表は固定だけ(order は断るので、allowed もそう書く)。
    expect(result.allowed).toContain(
      'Column order and pinning: pinning allowed (grid_set_view pin); order not allowed (the table has column groups).',
    );
    const flat = statefulTarget(capabilities({ columnGroups: false }));
    const flatResult = await viewOf(toolsFor(flat.target, { allowColumnLayout: true }));
    expect(flatResult.allowed).toContain('Column order and pinning: allowed (grid_set_view pin / order).');
    const noLayout = await viewOf(toolsFor(h.target));
    expect(noLayout.view.columnLayout).toEqual({ pinnedLeft: ['name'], pinnedRight: ['price'] });
  });

  it('道具の説明は行のキーの出どころを頭つきの名前で、許した道具だけ言う(R1-03 / R1-12)', () => {
    const h = statefulTarget();
    const descriptionOf = (tools: GridAgentTools, name: string) => tools.definitions.find((tool) => tool.name === name)?.description ?? '';
    const editOnly = toolsFor(h.target, { name: 'inv', readRows: false, editCells: true });
    const setCells = descriptionOf(editOnly, 'inv_set_cells');
    expect(setCells).toContain('inv_get_view (activeCell)');
    expect(setCells).not.toMatch(/read_rows|read_selection/);
    expect(descriptionOf(editOnly, 'inv_revert_changes')).not.toContain('read_changes');
    const reading = toolsFor(h.target, { name: 'inv', readRows: true, editCells: true });
    expect(descriptionOf(reading, 'inv_set_cells')).toContain('inv_read_rows');
    expect(descriptionOf(reading, 'inv_go_to_row')).toContain('the same as start in inv_read_rows');
    expect(descriptionOf(reading, 'inv_revert_changes')).toContain('inv_read_changes');
    expect(descriptionOf(reading, 'inv_read_rows')).toContain('for inv_go_to_row and inv_set_cells');
  });

  it('道具の並び', () => {
    const h = statefulTarget();
    expect(toolsFor(h.target).tools.map((tool) => tool.name).slice(0, 6)).toEqual([
      'grid_get_view',
      'grid_set_view',
      'grid_set_advanced_filter',
      'grid_set_page',
      'grid_open_rows',
      'grid_go_to_row',
    ]);
  });
});

describe('set_page(2.2.0)', () => {
  it('ページは 1 から数える', async () => {
    const h = statefulTarget();
    const tools = toolsFor(h.target);
    const result = await call(tools, 'grid_set_page', { page: 3, pageSize: null });
    expect(result).toMatchObject({ ok: true, changed: true, page: { page: 3, pageCount: 5, pageSize: 20, rows: 95 } });
    expect(h.page()).toEqual({ page: 2, pageSize: 20 });
  });

  it('1 ページの行の数を替えてからページへ', async () => {
    const h = statefulTarget();
    const result = await call(toolsFor(h.target), 'grid_set_page', { page: 2, pageSize: 50 });
    expect(result).toMatchObject({ ok: true, page: { page: 2, pageCount: 2, pageSize: 50 } });
  });

  it('無いページと読めない数は何も変えずに断る', async () => {
    const h = statefulTarget();
    const tools = toolsFor(h.target);
    expect(await call(tools, 'grid_set_page', { page: 6, pageSize: null })).toEqual({
      ok: false,
      error: 'There are only 5 pages. Nothing was changed.',
    });
    expect(await call(tools, 'grid_set_page', { page: 5, pageSize: 50 })).toMatchObject({ ok: false });
    expect((await call(tools, 'grid_set_page', { page: 0, pageSize: null })).ok).toBe(false);
    expect((await call(tools, 'grid_set_page', { page: null, pageSize: 2.5 })).ok).toBe(false);
    expect(h.page()).toEqual({ page: 0, pageSize: 20 });
  });

  it('高さに合わせる表では行の数が替わらないと伝える', async () => {
    const h = statefulTarget(capabilities(), true);
    const result = await call(toolsFor(h.target), 'grid_set_page', { page: null, pageSize: 50 });
    expect(result).toMatchObject({ ok: true, changed: false, note: expect.stringContaining('fits it to its height') });
  });

  it('高さに合わせる表ではページの数を替えた後の数で確かめる(R1-07)', async () => {
    const h = statefulTarget(capabilities(), true);
    const tools = toolsFor(h.target);
    // 50 行ずつなら 2 ページだが、行の数は 20 のままなので 5 ページ目へ移れる。
    const result = await call(tools, 'grid_set_page', { page: 5, pageSize: 50 });
    expect(result).toMatchObject({ ok: true, page: { page: 5, pageSize: 20 }, note: expect.stringContaining('fits it to its height') });
    expect(await call(tools, 'grid_set_page', { page: 6, pageSize: 50 })).toMatchObject({
      ok: false,
      error: 'There are only 5 pages. Nothing was changed.',
    });
    expect(h.page()).toEqual({ page: 4, pageSize: 20 });
  });

  it('行の数を替えた後にページが無ければ、行の数とページを戻す', async () => {
    const h = statefulTarget();
    const tools = toolsFor(h.target);
    await call(tools, 'grid_set_page', { page: 3, pageSize: null });
    expect(await call(tools, 'grid_set_page', { page: 3, pageSize: 50 })).toEqual({
      ok: false,
      error: 'There are only 2 pages of 50 rows. Nothing was changed.',
    });
    expect(h.page()).toEqual({ page: 2, pageSize: 20 });
  });

  it('ページ送りの無い表では断る', async () => {
    const h = statefulTarget(capabilities({ pagination: false }));
    expect(await call(toolsFor(h.target), 'grid_set_page', { page: 1, pageSize: null })).toEqual({
      ok: false,
      error: 'This table is not split into pages.',
    });
  });
});

describe('open_rows(2.2.0)', () => {
  it('ツリーの行: すべて開く・数のキーを文字で書いても閉じる・無いキーは変わらない', async () => {
    const h = statefulTarget();
    const tools = toolsFor(h.target);
    expect(await call(tools, 'grid_open_rows', { target: 'treeRows', open: true, keys: null, column: null })).toMatchObject({
      ok: true,
      changed: 2,
      unchanged: [],
    });
    expect(h.state().closedTreeRows).toEqual([]);
    const closed = await call(tools, 'grid_open_rows', { target: 'treeRows', open: false, keys: ['2', 3, 99], column: null });
    // 3 は子の無い行、99 は無いキー。
    expect(closed).toMatchObject({ ok: true, changed: 1, unchanged: [3, 99] });
    expect(h.state().closedTreeRows).toEqual([2]);
  });

  it('ツリーの行を開くときは親も開く(revealRow)', async () => {
    const h = statefulTarget();
    const tools = toolsFor(h.target);
    const result = await call(tools, 'grid_open_rows', { target: 'treeRows', open: true, keys: [2], column: null });
    expect(result).toMatchObject({ ok: true, changed: 1 });
    expect(h.target.setTreeRowOpen).toHaveBeenCalledWith(2, true);
  });

  it('行のキーを見せない道具では、ツリーの行はすべてだけ', async () => {
    const h = statefulTarget();
    const tools = toolsFor(h.target, { readRows: false });
    const result = await call(tools, 'grid_open_rows', { target: 'treeRows', open: true, keys: [1], column: null });
    expect(result.ok).toBe(false);
    expect(tools.tools.find((tool) => tool.name === 'grid_open_rows')?.description).toContain('treeRows: keys must be null (all rows)');
  });

  it('行のグループ: 名前で開くと上のグループも開く・path で閉じる・見せない列のグループは当たらない', async () => {
    const h = statefulTarget();
    const tools = toolsFor(h.target);
    const opened = await call(tools, 'grid_open_rows', { target: 'groups', open: true, keys: ['東京'], column: 'city' });
    expect(opened).toMatchObject({ ok: true, changed: 1, unchanged: [] });
    // 関東 › 東京 と、その上の関東が開く(見せない列の下の東京は当たらない)。
    expect(Array.from(h.collapsedGroups)).toEqual([]);
    const closed = await call(tools, 'grid_open_rows', {
      target: 'groups',
      open: false,
      keys: ['関西 › 大阪', '極秘', '名古屋'],
      column: null,
    });
    expect(closed).toMatchObject({ ok: true, changed: 1, unchanged: ['極秘', '名古屋'] });
    expect(Array.from(h.collapsedGroups)).toEqual(['r:関西/c:大阪']);
  });

  it('行のグループ: もう開いているグループは変わらないと返す・すべて閉じる', async () => {
    const h = statefulTarget();
    const tools = toolsFor(h.target);
    expect(await call(tools, 'grid_open_rows', { target: 'groups', open: true, keys: ['関西'], column: null })).toMatchObject({
      changed: 0,
      unchanged: ['関西'],
    });
    // 数えるのは AI に見せたグループだけ(見せない列 secret のグループは閉じても数えない。R1-08)。
    expect(await call(tools, 'grid_open_rows', { target: 'groups', open: false, keys: null, column: null })).toMatchObject({
      ok: true,
      changed: 3,
    });
    expect(await call(tools, 'grid_open_rows', { target: 'groups', open: true, keys: null, column: 'secret' })).toMatchObject({
      ok: false,
    });
  });

  it('展開行: キーで開く(開けない行は変わらない)・すべて開くは断る・すべて閉じる', async () => {
    const h = statefulTarget();
    const tools = toolsFor(h.target);
    expect(await call(tools, 'grid_open_rows', { target: 'detailRows', open: true, keys: ['1', 3, 9], column: null })).toMatchObject({
      ok: true,
      changed: 1,
      unchanged: [3, 9],
    });
    expect(Array.from(h.expanded)).toEqual([1]);
    expect((await call(tools, 'grid_open_rows', { target: 'detailRows', open: true, keys: null, column: null })).ok).toBe(false);
    expect(await call(tools, 'grid_open_rows', { target: 'detailRows', open: false, keys: ['1'], column: null })).toMatchObject({
      changed: 1,
    });
    // 閉じるときは開いている行のキーの形だけを渡す(展開の状態に別の形のキーを足さない)。
    expect(h.target.setDetailRowExpanded).not.toHaveBeenCalledWith('1', false);
    h.expanded.add(2);
    expect(await call(tools, 'grid_open_rows', { target: 'detailRows', open: false, keys: null, column: null })).toMatchObject({
      changed: 1,
    });
  });

  it('列のグループ: 名前で開閉・定義が無ければ閉じたグループを開くだけ', async () => {
    const h = statefulTarget();
    const withGroups = toolsFor(h.target, { columnGroups });
    expect(
      await call(withGroups, 'grid_open_rows', { target: 'columnGroups', open: true, keys: ['第 2 四半期'], column: null }),
    ).toMatchObject({ ok: true, changed: 1, unchanged: [] });
    expect(await call(withGroups, 'grid_open_rows', { target: 'columnGroups', open: false, keys: null, column: null })).toMatchObject({
      ok: true,
      changed: 2,
    });
    const plain = toolsFor(h.target);
    expect((await call(plain, 'grid_open_rows', { target: 'columnGroups', open: false, keys: null, column: null })).ok).toBe(false);
    expect(await call(plain, 'grid_open_rows', { target: 'columnGroups', open: true, keys: null, column: null })).toMatchObject({
      ok: true,
      changed: 2,
    });
  });

  it('表に無い機能・読めない入力は断る', async () => {
    const h = statefulTarget(capabilities({ treeData: false, rowGroups: false, detailRows: false, columnGroups: false }));
    const tools = toolsFor(h.target);
    for (const target of ['treeRows', 'groups', 'detailRows', 'columnGroups']) {
      expect((await call(tools, 'grid_open_rows', { target, open: true, keys: null, column: null })).ok).toBe(false);
    }
    expect((await call(tools, 'grid_open_rows', { target: 'rows', open: true, keys: null, column: null })).ok).toBe(false);
    expect((await call(tools, 'grid_open_rows', { target: 'treeRows', open: 'yes', keys: null, column: null })).ok).toBe(false);
  });
});

describe('set_view の列の固定と並び(2.2.0)', () => {
  it('許していない表では何も変えずに断る(入力にも出さない)', async () => {
    const h = statefulTarget();
    const tools = toolsFor(h.target);
    const schema = tools.definitions.find((tool) => tool.name === 'grid_set_view')?.inputSchema as { properties: object };
    expect(schema.properties).not.toHaveProperty('pin');
    const result = await call(tools, 'grid_set_view', refine({ pin: [{ column: 'name', side: 'left' }] }));
    expect(result.ok).toBe(false);
    expect(h.applyState).not.toHaveBeenCalled();
  });

  it('固定と並び(書いた列の場所へ書いた順に入れ、AI に見せない列は動かさない)。条件は refine で残す', async () => {
    const h = statefulTarget(capabilities({ columnGroups: false }));
    const tools = toolsFor(h.target, { allowColumnLayout: true });
    const schema = tools.definitions.find((tool) => tool.name === 'grid_set_view')?.inputSchema as { required: string[] };
    expect(schema.required).toEqual(expect.arrayContaining(['pin', 'order']));
    const result = await call(
      tools,
      'grid_set_view',
      refine({ pin: [{ column: 'price', side: 'left' }], order: ['price', 'name', 'region', 'city'] }),
    );
    expect(result).toMatchObject({ ok: true, changed: true });
    expect(h.state().columns).toEqual([
      { key: 'price', pinned: 'left' },
      { key: 'name' },
      { key: 'region' },
      { key: 'city' },
      { key: 'secret' },
    ]);
    expect(h.state().filters.columnFilters.price).toEqual(PRICE_FILTER);
    const unpinned = await call(tools, 'grid_set_view', refine({ pin: [{ column: 'price', side: 'none' }], order: null }));
    expect(unpinned).toMatchObject({ ok: true, changed: true });
    expect(h.state().columns?.[0]).toEqual({ key: 'price' });
    expect(await call(tools, 'grid_set_view', refine({ pin: [{ column: 'price', side: 'none' }], order: null }))).toMatchObject({
      ok: true,
      changed: false,
    });
  });

  it('誤りが 1 つでもあれば何も変えない・列のグループのある表は並べ替えない', async () => {
    const h = statefulTarget(capabilities({ columnGroups: false }));
    const tools = toolsFor(h.target, { allowColumnLayout: true });
    const bad = await call(
      tools,
      'grid_set_view',
      refine({ filters: [{ column: 'name', op: 'contains', value: '山', values: null, to: null, join: null }], pin: [{ column: 'secret', side: 'left' }], order: null }),
    );
    expect(bad).toEqual({ ok: false, error: 'Nothing was changed. pin: there is no column "secret".' });
    expect(h.applyState).not.toHaveBeenCalled();
    expect((await call(tools, 'grid_set_view', refine({ pin: null, order: ['name', 'name'] }))).ok).toBe(false);
    const grouped = statefulTarget();
    const groupedTools = toolsFor(grouped.target, { allowColumnLayout: true });
    expect(await call(groupedTools, 'grid_set_view', refine({ pin: null, order: ['price', 'name'] }))).toMatchObject({
      ok: false,
      error: expect.stringContaining('column groups'),
    });
    // 固定は列のグループのある表でもできる。
    expect((await call(groupedTools, 'grid_set_view', refine({ pin: [{ column: 'name', side: 'right' }], order: null }))).ok).toBe(true);
  });
});

// 追加(2.2.0 / 実アプリ 4 本の点検): docs/audits/2026-12-20-agent-tools-2/README.md の所見の直しです。
describe('実アプリの点検の修正(2.2.0)', () => {
  it('D3-07: open_rows は keys を省けず、column は行のグループのときだけ', async () => {
    const h = statefulTarget();
    const tools = toolsFor(h.target);
    expect(await call(tools, 'grid_open_rows', { target: 'treeRows', open: true, column: null })).toMatchObject({
      ok: false,
      error: expect.stringContaining('keys'),
    });
    expect(await call(tools, 'grid_open_rows', { target: 'treeRows', open: true, keys: null, column: 'city' })).toMatchObject({
      ok: false,
    });
    expect(h.target.expandAllTreeRows).not.toHaveBeenCalled();
  });

  it('D3-01 / D3-05: keys: null と column でその列のグループだけをすべて開閉し、column も無ければ見せない列のグループは数えない', async () => {
    const h = statefulTarget();
    const tools = toolsFor(h.target);
    expect(await call(tools, 'grid_open_rows', { target: 'groups', open: false, keys: null, column: 'city' })).toMatchObject({
      ok: true,
      changed: 2,
    });
    expect(Array.from(h.collapsedGroups).sort()).toEqual(['r:関東', 'r:関東/c:東京', 'r:関東/c:横浜', 'r:関西/c:大阪'].sort());
    expect(h.target.collapseAllGroups).not.toHaveBeenCalled();
    const all = await call(tools, 'grid_open_rows', { target: 'groups', open: true, keys: null, column: null });
    expect(all).toMatchObject({ ok: true, note: expect.stringContaining('not counted') });
    expect(h.target.expandAllGroups).toHaveBeenCalled();
  });

  it('D4-01: 表に無い機能のメソッドは呼ばない(/lazy の読み込み前の警告を出さない)', async () => {
    const h = statefulTarget(capabilities({ pagination: false, rowGroups: false }));
    const getPageInfo = vi.spyOn(h.target, 'getPageInfo');
    const getGroupRows = vi.spyOn(h.target, 'getGroupRows');
    const tools = toolsFor(h.target);
    await viewOf(tools);
    await call(tools, 'grid_read_rows', { start: 0, count: 2, columns: null });
    expect((await call(tools, 'grid_set_page', { page: 2, pageSize: null })).ok).toBe(false);
    expect(getPageInfo).not.toHaveBeenCalled();
    expect(getGroupRows).not.toHaveBeenCalled();
  });

  it('D1-06: pin に同じ列を 2 回書くと何も変えずに断る', async () => {
    const h = statefulTarget(capabilities({ columnGroups: false }));
    const tools = toolsFor(h.target, { allowColumnLayout: true });
    const result = await call(
      tools,
      'grid_set_view',
      refine({ pin: [{ column: 'name', side: 'left' }, { column: 'name', side: 'right' }], order: null }),
    );
    expect(result).toMatchObject({ ok: false, error: expect.stringContaining('listed twice') });
    expect(h.applyState).not.toHaveBeenCalled();
  });

  it('D3-03: アプリが列の変更を取り込まなかったら(onColumnsChange が無い)、dropped で知らせて changed にしない', async () => {
    const h = statefulTarget(capabilities({ columnGroups: false }));
    const ignoring: GridAgentTarget = { ...h.target, applyState: vi.fn() };
    const tools = toolsFor(ignoring, { allowColumnLayout: true });
    const result = await call(tools, 'grid_set_view', refine({ pin: [{ column: 'price', side: 'left' }], order: null }));
    expect(result).toMatchObject({ ok: true, changed: false, dropped: [expect.stringContaining('onColumnsChange')] });
  });

  it('D1-04 / D1-05: AI に見せない列を使う詳細フィルターは allowed で「変えられない」と言う', async () => {
    const h = statefulTarget(capabilities({ advancedFilter: true }));
    h.target.applyState({
      filters: { advancedFilter: { join: 'and', items: [{ columnKey: 'secret', filter: { kind: 'text', value: '秘' } }] } },
    });
    const result = await viewOf(toolsFor(h.target));
    expect(result.allowed.some((line) => line.startsWith('Advanced filter: not allowed (the current one uses columns you cannot see'))).toBe(
      true,
    );
  });
});

describe('gridAgentLayout の部品', () => {
  it('order は書いた列の今の場所へ入れる', () => {
    const read = readAgentColumnLayout(
      [{ key: 'a' }, { key: 'x' }, { key: 'b' }, { key: 'c' }],
      null,
      ['c', 'a'],
      new Set(['a', 'b', 'c']),
      null,
    );
    expect(read).toEqual({ ok: true, columns: [{ key: 'c' }, { key: 'x' }, { key: 'b' }, { key: 'a' }] });
  });

  it('グループの path と名前で探す', () => {
    const entries = listAgentGroups(GROUPS, new Set(['region', 'city']));
    expect(entries.map((entry) => entry.parentKey)).toEqual([null, 'r:関東', 'r:関東', null, 'r:関西']);
    const { matched, notFound } = matchAgentGroups(entries, ['関東 › 東京', '大阪', 5], null);
    expect(matched.map((entry) => entry.groupKey)).toEqual(['r:関東/c:東京', 'r:関西/c:大阪']);
    expect(notFound).toEqual([5]);
  });
});