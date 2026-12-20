// 追加(2.2.0 / エージェントの道具を広げる): set_view の文字の条件の種類と 2 つ目の条件、get_view の詳細フィルターと使える機能、
//   set_advanced_filter を、状態を持つハンドルの偽物で確かめます(本物のグリッドでは React 版の ai/gridAgentTools.integration.test.tsx)。
// @vitest-environment jsdom
import { describe, it, expect, vi } from 'vitest';
import { createGridAgentTools, type GridAgentTarget, type GridAgentTools } from './gridAgentTools';
import { withSecondConditionsLast, describeAgentColumnLine } from './gridAgentFilters';
import type { GridCapabilities, GridColumn, GridState, GridStatePatch } from '../model/gridTypes.unbound';

type Row = { id: number; name: string; city: string; status: string; price: number; date: string };
const option = (value: string) => ({ value, label: value });
const columns: GridColumn<Row>[] = [
  { key: 'name', title: '名前', width: 120, filterType: 'text' },
  { key: 'city', title: '都市', width: 100, filterType: 'textSet', filterOptions: ['東京', '大阪', '名古屋'].map(option) },
  { key: 'status', title: '状態', width: 100, filterType: 'set', filterOptions: ['新規', '済み'].map(option) },
  { key: 'price', title: '価格', width: 100, filterType: 'number' },
  { key: 'date', title: '日付', width: 100, filterType: 'dateSet' },
  { key: 'secret', title: '秘密', width: 100, filterType: 'text' },
];

const capabilities = (overrides: Partial<GridCapabilities> = {}): GridCapabilities => ({
  columnFilters: true,
  filterConditions: 2,
  advancedFilter: true,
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
  insertRows: false,
  deleteRows: false,
  cellNotes: false,
  editNotes: false,
  stableRowKeys: true,
  ...overrides,
});

type Harness = { target: GridAgentTarget; state: () => GridState; applyState: ReturnType<typeof vi.fn> };

// applyState で状態を書き換える偽物(set_view は columns: undefined を渡すことがある)。
const statefulTarget = (initial: Partial<GridState['filters']> = {}, caps: GridCapabilities | null = capabilities()): Harness => {
  let state: GridState = {
    version: 2,
    columnWidths: {},
    filters: { globalText: '', columnFilters: {}, ...initial },
    sort: [],
  };
  const applyState = vi.fn((patch: GridStatePatch) => {
    state = {
      ...state,
      ...(patch.sort ? { sort: patch.sort } : {}),
      filters: { ...state.filters, ...(patch.filters ?? {}) },
    };
  });
  const target: GridAgentTarget = {
    getState: () => state,
    applyState,
    getRowCounts: () => ({ shown: 2, total: 2, loading: false }),
    getRowKey: (index) => (index < 2 ? index + 1 : null),
    getViewRowIndex: (key) => (key === 1 ? 0 : key === 2 ? 1 : -1),
    getColIndex: (key) => columns.findIndex((column) => column.key === key),
    getActiveCell: () => null,
    getSelection: () => null,
    revealRow: vi.fn(),
    scrollToRow: vi.fn(),
    getExportData: () => ({ columns: [], rows: [] }),
    setCellValues: vi.fn(() => ({ written: 0, skipped: [], marked: [] })),
    ...(caps ? { getCapabilities: () => caps } : {}),
  };
  return { target, state: () => state, applyState };
};

const toolsFor = (target: GridAgentTarget, extra: Partial<Parameters<typeof createGridAgentTools<Row>>[0]> = {}): GridAgentTools =>
  createGridAgentTools<Row>({ grid: () => target, columns, columnHints: { secret: false }, ...extra });

const call = async (tools: GridAgentTools, name: string, input: unknown): Promise<Record<string, unknown>> => {
  const tool = tools.tools.find((item) => item.name === name);
  if (!tool) {
    throw new Error(`no tool ${name}`);
  }
  return (await tool.execute(input)) as Record<string, unknown>;
};

const filter = (column: string, op: string, value: string | null = null, join: string | null = null, extra: Record<string, unknown> = {}) => ({
  column,
  op,
  value,
  values: null,
  to: null,
  join,
  ...extra,
});

const setView = (filters: unknown[], mode: 'replace' | 'refine' = 'replace') => ({
  mode,
  filters,
  sort: null,
  search: null,
  hide: [],
  show: [],
});

describe('set_view の文字の条件と 2 つ目の条件(2.2.0)', () => {
  it('文字の列で「等しい」「で始まる」を書ける(今までは「含む」だけ)', async () => {
    const h = statefulTarget();
    const tools = toolsFor(h.target);
    const result = await call(tools, 'grid_set_view', setView([filter('name', 'equals', '山田')]));
    expect(result.ok).toBe(true);
    expect(h.state().filters.columnFilters.name).toEqual({ kind: 'text', value: '山田', mode: 'equals' });
    await call(tools, 'grid_set_view', setView([filter('name', 'startsWith', '山')]));
    expect(h.state().filters.columnFilters.name).toEqual({ kind: 'text', value: '山', mode: 'startsWith' });
  });

  it('join で 2 つ目の条件をつなぐ(同じ答えの 1 つ目が後に書かれていても読む)', async () => {
    const h = statefulTarget();
    const tools = toolsFor(h.target);
    const result = await call(
      tools,
      'grid_set_view',
      setView([filter('price', '>', '1000', 'or'), filter('price', '<', '100')]),
    );
    expect(result.ok).toBe(true);
    expect(h.state().filters.columnFilters.price).toMatchObject({
      kind: 'number',
      parsed: { mode: 'comparison', operator: '<', value: 100 },
      second: { join: 'or', condition: { mode: 'comparison', operator: '>', value: 1000 } },
    });
  });

  it('refine では今の 1 つ目の条件へ 2 つ目をつなぐ', async () => {
    const h = statefulTarget({ columnFilters: { name: { kind: 'text', value: '山' } } });
    const tools = toolsFor(h.target);
    const result = await call(tools, 'grid_set_view', setView([filter('name', 'endsWith', '子', 'and')], 'refine'));
    expect(result.ok).toBe(true);
    expect(h.state().filters.columnFilters.name).toEqual({
      kind: 'text',
      value: '山',
      second: { join: 'and', condition: { mode: 'endsWith', value: '子' } },
    });
  });

  it('列の条件を書き直すと 2 つ目は外れ、選んだ値だけを書いたときは条件も 2 つ目も残る', async () => {
    const h = statefulTarget({
      columnFilters: {
        price: { kind: 'number', raw: '>10', parsed: { mode: 'comparison', operator: '>', value: 10 }, second: { join: 'and', condition: { mode: 'comparison', operator: '<', value: 50 } } },
        city: { kind: 'textSet', condition: { mode: 'contains', value: '京' }, set: null, second: { join: 'or', condition: { mode: 'equals', value: '大阪' } } },
      },
    });
    const tools = toolsFor(h.target);
    await call(tools, 'grid_set_view', setView([filter('price', '>=', '20')], 'refine'));
    expect(h.state().filters.columnFilters.price).not.toHaveProperty('second');
    await call(tools, 'grid_set_view', setView([filter('city', 'in', null, null, { values: ['東京'] })], 'refine'));
    expect(h.state().filters.columnFilters.city).toMatchObject({
      condition: { mode: 'contains', value: '京' },
      second: { join: 'or', condition: { mode: 'equals', value: '大阪' } },
      set: { values: ['東京'] },
    });
  });

  it.each([
    ['条件 1 つの列', { filterConditions: 1 as const }, 'name', [filter('name', 'contains', 'a'), filter('name', 'contains', 'b', 'or')], '2 つ目の条件は使えない'],
    ['1 つ目の無い 2 つ目', {}, 'price', [filter('price', '>', '1', 'and')], '1 つ目の条件が要ります'],
    ['1 列に 2 つ目が 2 つ', {}, 'price', [filter('price', '>', '1'), filter('price', '<', '9', 'and'), filter('price', '<', '8', 'or')], '1 列に 1 つまで'],
    ['選ぶ値を 2 つ目に', {}, 'city', [filter('city', 'contains', '京'), filter('city', 'in', null, 'or', { values: ['東京'] })], '値の選択は 2 つ目の条件にできません'],
    ['読めない join', {}, 'name', [filter('name', 'contains', 'a'), filter('name', 'contains', 'b', 'xor')], 'xor'],
  ])('%s は使えない部分を dropped に理由つきで返す(2 つ目は入れない)', async (_label, caps, key, filters, message) => {
    const h = statefulTarget({}, capabilities(caps));
    const tools = toolsFor(h.target);
    const result = await call(tools, 'grid_set_view', setView(filters));
    expect(result.ok).toBe(true);
    expect((result.dropped as string[]).join('\n')).toContain(message);
    const value = h.state().filters.columnFilters[key] as { second?: { join: string } } | undefined;
    // 1 列に 2 つ目が 2 つのときは最初の 2 つ目だけが入る。
    expect(value?.second?.join ?? null).toBe(message === '1 列に 1 つまで' ? 'and' : null);
  });

  it('getCapabilities の無いハンドル(2.1 まで)は列の filterConditions だけで決める', async () => {
    const old = statefulTarget({}, null);
    const result = await call(toolsFor(old.target), 'grid_set_view', setView([filter('price', '>', '1'), filter('price', '<', '9', 'and')]));
    expect((result.dropped as string[]).length).toBe(1);
    expect(old.state().filters.columnFilters.price).not.toHaveProperty('second');
    const own = statefulTarget({}, null);
    const ownColumns = columns.map((column) => (column.key === 'price' ? { ...column, filterConditions: 2 as const } : column));
    await call(
      createGridAgentTools<Row>({ grid: () => own.target, columns: ownColumns }),
      'grid_set_view',
      setView([filter('price', '>', '1'), filter('price', '<', '9', 'and')]),
    );
    expect(own.state().filters.columnFilters.price).toHaveProperty('second.join', 'and');
  });

  it('withSecondConditionsLast は join のある条件を後ろへ並べ、形の違う答えはそのまま返す', () => {
    const answer = { filters: [{ column: 'a', join: 'or' }, { column: 'b', join: null }, { column: 'c' }] };
    expect(withSecondConditionsLast(answer)).toEqual({ filters: [{ column: 'b', join: null }, { column: 'c' }, { column: 'a', join: 'or' }] });
    expect(withSecondConditionsLast('x')).toBe('x');
    expect(withSecondConditionsLast({ filters: 1 })).toEqual({ filters: 1 });
  });

  it('describeAgentColumnLine は条件 2 つの列だけに書き足す(条件の無い列には書かない)', () => {
    expect(describeAgentColumnLine('- price: number', 2)).toContain('second condition allowed');
    expect(describeAgentColumnLine('- price: number', 1)).toBe('- price: number');
    expect(describeAgentColumnLine('- x: no ops.', 2)).toBe('- x: no ops.');
  });
});

describe('get_view の 2 つ目の条件・詳細フィルター・使える機能(2.2.0)', () => {
  it('2 つ目の条件を join つきで見せ、使える機能と詳細フィルターの許しを書く', async () => {
    const h = statefulTarget({
      columnFilters: { name: { kind: 'text', value: '山', mode: 'startsWith', second: { join: 'or', condition: { mode: 'endsWith', value: '子' } } } },
    });
    const result = await call(toolsFor(h.target), 'grid_get_view', {});
    const view = result.view as { filters: Record<string, unknown>[]; advancedFilter?: unknown };
    expect(view.filters).toEqual([
      expect.objectContaining({ column: 'name', op: 'startsWith', value: '山', join: null }),
      expect.objectContaining({ column: 'name', op: 'endsWith', value: '子', join: 'or' }),
    ]);
    expect(view.advancedFilter).toBeNull();
    expect(result.features).toEqual(capabilities());
    expect((result.allowed as string[]).some((line) => line.includes('Advanced filter: allowed (grid_set_advanced_filter)'))).toBe(true);
    expect((result.columns as string[]).find((line) => line.includes('price'))).toContain('second condition allowed');
  });

  it('詳細フィルターを道具の形で見せ、見せない列を使う詳細フィルターは中身を見せずに数だけ数える', async () => {
    const advancedFilter = {
      join: 'or' as const,
      items: [
        { columnKey: 'price', filter: { kind: 'number' as const, raw: '>=1000', parsed: { mode: 'comparison' as const, operator: '>=' as const, value: 1000 } } },
        { join: 'and' as const, items: [{ columnKey: 'name', filter: { kind: 'text' as const, value: 'A' }, not: true }] },
      ],
    };
    const shown = await call(toolsFor(statefulTarget({ advancedFilter }).target), 'grid_get_view', {});
    expect((shown.view as { advancedFilter: unknown }).advancedFilter).toEqual({
      join: 'or',
      items: [
        { column: 'price', op: 'greaterThanOrEqual', value: '1000', to: null, values: null },
        { join: 'and', items: [{ column: 'name', op: 'notContains', value: 'A', to: null, values: null }] },
      ],
    });
    expect(shown.otherConditions).toBeUndefined();

    const hidden = { join: 'and' as const, items: [{ columnKey: 'secret', filter: { kind: 'text' as const, value: 'x' } }] };
    const result = await call(toolsFor(statefulTarget({ advancedFilter: hidden }).target), 'grid_get_view', {});
    expect((result.view as Record<string, unknown>).advancedFilter).toBeUndefined();
    expect((result.otherConditions as { filters: number }).filters).toBe(1);
  });

  it('詳細フィルターの無い表は「not available」で features も出さない(getCapabilities の無いハンドル)', async () => {
    const result = await call(toolsFor(statefulTarget({}, null).target), 'grid_get_view', {});
    expect((result.allowed as string[]).some((line) => line.includes('Advanced filter: not available'))).toBe(true);
    expect(result.features).toBeUndefined();
    expect((result.view as Record<string, unknown>).advancedFilter).toBeUndefined();
  });
});

describe('set_advanced_filter(2.2.0)', () => {
  const advanced = (items: unknown[], join = 'and') => ({ filter: { join, items } });
  const condition = (column: string, op: string, value: string | null = null, extra: Record<string, unknown> = {}) => ({
    column,
    op,
    value,
    to: null,
    values: null,
    ...extra,
  });

  it('条件とまとまりを書いて件数を返し、null で外す', async () => {
    const h = statefulTarget();
    const tools = toolsFor(h.target);
    const result = await call(
      tools,
      'grid_set_advanced_filter',
      advanced(
        [
          condition('price', 'between', '100', { to: '200' }),
          { join: 'or', items: [condition('status', 'noneOf', null, { values: ['新規', '済み'] }), condition('name', 'blank')] },
        ],
        'and',
      ),
    );
    expect(result).toMatchObject({ ok: true, changed: true, rowCounts: { shown: 2 } });
    expect(h.state().filters.advancedFilter).toEqual({
      join: 'and',
      items: [
        { columnKey: 'price', filter: expect.objectContaining({ kind: 'number', parsed: { mode: 'range', min: 100, max: 200 } }) },
        {
          join: 'or',
          items: [
            { columnKey: 'status', filter: { kind: 'set', mode: 'include', values: ['新規', '済み'] }, not: true },
            { columnKey: 'name', filter: { kind: 'text', value: '', mode: 'blank' } },
          ],
        },
      ],
    });
    // 同じものをもう一度書いても changed: false。
    expect(
      await call(
        tools,
        'grid_set_advanced_filter',
        advanced(
          [
            condition('price', 'between', '100', { to: '200' }),
            { join: 'or', items: [condition('status', 'noneOf', null, { values: ['新規', '済み'] }), condition('name', 'blank')] },
          ],
          'and',
        ),
      ),
    ).toMatchObject({ ok: true, changed: false });
    expect(await call(tools, 'grid_set_advanced_filter', { filter: null })).toMatchObject({ ok: true, changed: true });
    expect(h.state().filters.advancedFilter).toBeNull();
  });

  it('1 つでも使えない条件があれば何も変えずにすべての理由を返す', async () => {
    const h = statefulTarget();
    const result = await call(
      toolsFor(h.target),
      'grid_set_advanced_filter',
      advanced([
        condition('nope', 'contains', 'a'),
        condition('price', 'contains', 'a'),
        condition('price', 'greaterThan', 'abc'),
        condition('date', 'onOrAfter', '12/40'),
        condition('status', 'anyOf', null, { values: ['札幌'] }),
        condition('city', 'anyOf', null, { values: ['東京'] }),
        condition('secret', 'contains', 'x'),
        { join: 'and', items: [{ join: 'or', items: [condition('name', 'contains', 'a')] }] },
      ]),
    );
    expect(result.ok).toBe(false);
    const error = String(result.error);
    expect(error).toContain('Nothing was changed');
    expect(error).toContain('no column "nope"');
    expect(error).toContain('op "contains" can\'t be used here');
    expect(error).toContain('is not a number');
    expect(error).toContain('is not a date');
    expect(error).toContain('"札幌" is not among');
    expect(error).toContain('(column "city"): op "anyOf" can\'t be used here');
    expect(error).toContain('no column "secret"');
    expect(error).toContain('a group cannot be inside a group');
    expect(h.applyState).not.toHaveBeenCalled();
  });

  it('グリッドで詳細フィルターが無い・絞り込みを許していないときは断る', async () => {
    const off = statefulTarget({}, capabilities({ advancedFilter: false }));
    expect(String((await call(toolsFor(off.target), 'grid_set_advanced_filter', { filter: null })).error)).toContain('not available');
    const old = statefulTarget({}, null);
    expect((await call(toolsFor(old.target), 'grid_set_advanced_filter', { filter: null })).ok).toBe(false);
    const noFilter = statefulTarget();
    expect(
      String((await call(toolsFor(noFilter.target, { allowFilter: false }), 'grid_set_advanced_filter', { filter: null })).error),
    ).toContain('not allowed');
    expect((await call(toolsFor(noFilter.target), 'grid_set_advanced_filter', {})).ok).toBe(false);
  });

  it('見せない列を使う詳細フィルターは変えず、アプリが入れた画面で表せない条件があるときは外すことだけができる', async () => {
    const hidden = statefulTarget({
      advancedFilter: { join: 'and', items: [{ columnKey: 'secret', filter: { kind: 'text', value: 'x' } }] },
    });
    const result = await call(toolsFor(hidden.target), 'grid_set_advanced_filter', { filter: null });
    expect(String(result.error)).toContain('columns you cannot see');
    expect(hidden.applyState).not.toHaveBeenCalled();

    // 2 つ目の条件つきの記述子は画面の 1 行で表せない(fixed)。
    const fixed = statefulTarget({
      advancedFilter: {
        join: 'and',
        items: [
          {
            columnKey: 'price',
            filter: { kind: 'number', raw: '>1', parsed: { mode: 'comparison', operator: '>', value: 1 }, second: { join: 'or', condition: { mode: 'blank' } } },
          },
        ],
      },
    });
    const tools = toolsFor(fixed.target);
    const view = await call(tools, 'grid_get_view', {});
    expect((view.view as { advancedFilter: { items: unknown[] } }).advancedFilter.items[0]).toMatchObject({ fixed: true });
    const write = await call(tools, 'grid_set_advanced_filter', advanced([condition('name', 'contains', 'a')]));
    expect(String(write.error)).toContain('made by the app');
    expect(await call(tools, 'grid_set_advanced_filter', { filter: null })).toMatchObject({ ok: true, changed: true });
  });

  it('set_view は詳細フィルターを変えずに kept で返す', async () => {
    const h = statefulTarget({
      advancedFilter: { join: 'and', items: [{ columnKey: 'name', filter: { kind: 'text', value: 'A' } }] },
    });
    const result = await call(toolsFor(h.target), 'grid_set_view', setView([filter('price', 'gt', '1')]));
    expect(result.ok).toBe(true);
    expect((result.kept as unknown[]).length).toBeGreaterThan(0);
    expect(h.state().filters.advancedFilter).toEqual({ join: 'and', items: [{ columnKey: 'name', filter: { kind: 'text', value: 'A' } }] });
  });
});