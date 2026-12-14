// 追加(1.21.0 / 詳細フィルター): 状態(保存と復元・パッチ・reducer)・行パイプライン・serverSide の query・
//   相対日付のキー・AI が詳細フィルターをどう扱うかのテストです。
import { describe, expect, it } from 'vitest';
import {
  buildGridState,
  dropUnknownColumnKeys,
  isSameAdvancedFilter,
  isSameFilterState,
  migrateGridState,
  migrateGridStatePatch,
  readAdvancedFilterInput,
} from './gridState';
import { buildServerSideQuery, serializeServerSideQuery } from './serverSideQuery';
import { columnFiltersUseRelativeDate, resolveRelativeDateFilterKey } from './filtering';
import { readGridAskAnswer, removeGridAskItem, type GridAskOptions } from './gridAsk';
import { DEFAULT_GRID_ASK_LOCALE_TEXT } from './gridAskLocaleText';
import { gridActions } from '../model/gridActions';
import { createInitialGridUiState, gridUiReducer } from '../model/gridReducer';
import { createRowPipelineResolver } from '../engine/rowPipeline';
import { fullCoreFeatures } from '../engine/fullFeatures';
import type { GridAdvancedFilter, GridColumn } from '../model/gridTypes.unbound';

type Row = { id: number; name: string; amount: number; area: string };

const columns: GridColumn<Row>[] = [
  { key: 'id', title: 'ID', width: 80 },
  { key: 'name', title: '名前', width: 120, filterType: 'text' },
  { key: 'amount', title: '金額', width: 100, filterType: 'number' },
  { key: 'area', title: '地域', width: 100, filterType: 'set' },
  { key: 'date', title: '日付', width: 100, filterType: 'dateSet' },
];

const amountAtLeast = (value: number) => ({
  kind: 'number' as const,
  raw: `>=${value}`,
  parsed: { mode: 'comparison' as const, operator: '>=' as const, value },
});

const advanced: GridAdvancedFilter = {
  join: 'or',
  items: [
    { columnKey: 'amount', filter: amountAtLeast(100) },
    {
      join: 'and',
      items: [
        { columnKey: 'area', filter: { kind: 'set', mode: 'include', values: ['東京'] } },
        { columnKey: 'name', filter: { kind: 'text', value: 'a' }, not: true },
      ],
    },
  ],
};

describe('状態の読み書き', () => {
  it('readAdvancedFilterInput は形を検査して複製する(壊れた条件・空のまとまりは捨て、つなぎは or 以外 and)', () => {
    const read = readAdvancedFilterInput(advanced);
    expect(read).toEqual(advanced);
    expect(read).not.toBe(advanced);
    expect(
      readAdvancedFilterInput({
        join: 'xor',
        items: [
          { columnKey: 'name', filter: { kind: 'text', value: 'x' }, not: 'yes' },
          { columnKey: 'name', filter: { kind: 'bogus' } },
          { columnKey: 3, filter: { kind: 'text', value: 'x' } },
          { join: 'or', items: [] },
          'str',
        ],
      }),
    ).toEqual({ join: 'and', items: [{ columnKey: 'name', filter: { kind: 'text', value: 'x' } }] });
    expect(readAdvancedFilterInput({ join: 'and', items: [] })).toBeNull();
    // 効かない条件(空の文字・値の無い set)は捨てる(見直し QA-3。表と要約・保存の食い違いを作らない)。
    expect(
      readAdvancedFilterInput({
        join: 'or',
        items: [
          { columnKey: 'name', filter: { kind: 'text', value: '  ' } },
          { columnKey: 'name', filter: { kind: 'text', value: 'y' } },
        ],
      }),
    ).toEqual({ join: 'or', items: [{ columnKey: 'name', filter: { kind: 'text', value: 'y' } }] });
    expect(readAdvancedFilterInput({ join: 'and', items: [{ columnKey: 'name', filter: { kind: 'text', value: '' } }] })).toBeNull();
    expect(readAdvancedFilterInput(null)).toBeNull();
    expect(readAdvancedFilterInput([1])).toBeNull();
  });

  it('深すぎる入れ子は読まない(16 段まで)', () => {
    let deep: unknown = { columnKey: 'name', filter: { kind: 'text', value: 'x' } };
    for (let i = 0; i < 40; i += 1) {
      deep = { join: 'and', items: [deep] };
    }
    expect(readAdvancedFilterInput(deep)).toBeNull();
  });

  it('buildGridState / migrateGridState は詳細フィルターを複製して運ぶ。無ければ 1.20 と同じ形', () => {
    const state = buildGridState({}, { globalText: '', columnFilters: {}, advancedFilter: advanced }, []);
    expect(state.filters.advancedFilter).toEqual(advanced);
    expect(state.filters.advancedFilter).not.toBe(advanced);
    expect(migrateGridState(JSON.parse(JSON.stringify(state))).filters.advancedFilter).toEqual(advanced);
    const plain = buildGridState({}, { globalText: '', columnFilters: {} }, []);
    expect('advancedFilter' in plain.filters).toBe(false);
    expect('advancedFilter' in migrateGridState(plain).filters).toBe(false);
  });

  it('isSameAdvancedFilter / isSameFilterState は詳細フィルターも比べる', () => {
    expect(isSameAdvancedFilter(advanced, readAdvancedFilterInput(advanced))).toBe(true);
    expect(isSameAdvancedFilter(advanced, { ...advanced, join: 'and' })).toBe(false);
    expect(isSameAdvancedFilter(null, undefined)).toBe(true);
    expect(isSameAdvancedFilter(advanced, null)).toBe(false);
    expect(
      isSameFilterState(
        { globalText: '', columnFilters: {}, advancedFilter: advanced },
        { globalText: '', columnFilters: {} },
      ),
    ).toBe(false);
  });

  it('パッチ: advancedFilter を書けばその値(null で外す)・columnFilters だけ書けば外す・どちらも無ければ触らない', () => {
    expect(migrateGridStatePatch({ filters: { advancedFilter: advanced } }).filters?.advancedFilter).toEqual(advanced);
    expect(migrateGridStatePatch({ filters: { advancedFilter: null } }).filters?.advancedFilter).toBeNull();
    expect(migrateGridStatePatch({ filters: { columnFilters: {} } }).filters?.advancedFilter).toBeNull();
    expect(migrateGridStatePatch({ filters: { globalText: 'a' } }).filters?.advancedFilter).toBeUndefined();
    expect(migrateGridStatePatch({ sort: [] }).filters).toBeUndefined();
  });

  it('dropUnknownColumnKeys は今の列に無い条件を詳細フィルターからも外す', () => {
    const patch = migrateGridStatePatch({ filters: { advancedFilter: advanced } });
    const { patch: next, dropped } = dropUnknownColumnKeys(patch, new Set(['id', 'amount', 'area']));
    expect(next.filters?.advancedFilter).toEqual({
      join: 'or',
      items: [
        { columnKey: 'amount', filter: amountAtLeast(100) },
        { join: 'and', items: [{ columnKey: 'area', filter: { kind: 'set', mode: 'include', values: ['東京'] } }] },
      ],
    });
    expect(dropped).toContain('name');
  });
});

describe('reducer', () => {
  it('filter/setAdvanced は入れ、同じ中身なら同じ状態を返し、null で外す', () => {
    const s0 = createInitialGridUiState();
    const s1 = gridUiReducer(s0, gridActions.setAdvancedFilter(advanced));
    expect(s1.filters.advancedFilter).toEqual(advanced);
    expect(gridUiReducer(s1, gridActions.setAdvancedFilter(readAdvancedFilterInput(advanced)))).toBe(s1);
    const s2 = gridUiReducer(s1, gridActions.setAdvancedFilter(null));
    expect('advancedFilter' in s2.filters).toBe(false);
    expect(gridUiReducer(s0, gridActions.setAdvancedFilter(null))).toBe(s0);
  });

  it('filter/setAll は中身の同じ詳細フィルターなら今のものを残す(applyState のたびに下書きを捨てない。見直し QA-7)', () => {
    const s1 = gridUiReducer(createInitialGridUiState(), gridActions.setAdvancedFilter(advanced));
    const before = s1.filters.advancedFilter;
    const copy = readAdvancedFilterInput(advanced)!;
    const s2 = gridUiReducer(s1, gridActions.setAllFilters({ globalText: 'x', columnFilters: {}, advancedFilter: copy }));
    expect(s2.filters.globalText).toBe('x');
    expect(s2.filters.advancedFilter).toBe(before);
    const other: GridAdvancedFilter = { join: 'or', items: [{ columnKey: 'name', filter: { kind: 'text', value: 'zz' } }] };
    const s3 = gridUiReducer(s2, gridActions.setAllFilters({ globalText: 'x', columnFilters: {}, advancedFilter: other }));
    expect(s3.filters.advancedFilter).toBe(other);
    const s4 = gridUiReducer(s3, gridActions.setAllFilters({ globalText: 'x', columnFilters: {}, advancedFilter: null }));
    expect('advancedFilter' in s4.filters).toBe(false);
  });

  it('filter/resetAll は詳細フィルターも外す', () => {
    const s1 = gridUiReducer(createInitialGridUiState(), gridActions.setAdvancedFilter(advanced));
    const s2 = gridUiReducer(s1, gridActions.resetAllFilters());
    expect(s2.filters.advancedFilter).toBeUndefined();
  });

  it('columns から消えた列の条件は詳細フィルターからも外し、何も残らなければ詳細フィルターごと外す', () => {
    const col = (key: string): GridColumn<unknown> => ({ key, title: key, width: 80 });
    const s1 = gridUiReducer(createInitialGridUiState(), gridActions.setAdvancedFilter(advanced));
    const s2 = gridUiReducer(s1, gridActions.reconcileColumnWidths([col('amount'), col('area'), col('name')], [col('area'), col('name')]));
    expect(s2.filters.advancedFilter).toEqual({ join: 'or', items: [advanced.items[1]] });
    const s3 = gridUiReducer(s2, gridActions.reconcileColumnWidths([col('area'), col('name')], [col('x')]));
    expect(s3.filters.advancedFilter).toBeUndefined();
  });
});

describe('行パイプラインと serverSide の query', () => {
  const rows: Row[] = [
    { id: 1, name: 'abc', amount: 50, area: '東京' },
    { id: 2, name: 'xyz', amount: 20, area: '東京' },
    { id: 3, name: 'xyz', amount: 300, area: '大阪' },
    { id: 4, name: 'xyz', amount: 10, area: '大阪' },
  ];
  const inputs = (pipeline: ReturnType<typeof createRowPipelineResolver<Row>>, extra: Record<string, unknown> = {}) => ({
    rows,
    filterSortColumns: columns,
    columnFilters: {},
    globalFilteredOrder: pipeline.resolveBaseOrder(rows.length),
    sort: [],
    rowDragAvailable: true,
    ...extra,
  });

  it('列フィルターの後に「かつ」で掛け、並べ替えはその後。manualFiltering では掛けない', () => {
    const pipeline = createRowPipelineResolver<Row>(fullCoreFeatures);
    const first = pipeline.resolveOrder(inputs(pipeline, { advancedFilter: advanced }));
    expect(Array.from(first.order)).toEqual([1, 2]);
    const withColumn = pipeline.resolveOrder(
      inputs(pipeline, {
        advancedFilter: advanced,
        columnFilters: { area: { kind: 'set', mode: 'include', values: ['大阪'] } },
        sort: [{ columnKey: 'amount', direction: 'desc' }],
      }),
    );
    expect(Array.from(withColumn.order)).toEqual([2]);
    const manual = pipeline.resolveOrder(inputs(pipeline, { advancedFilter: advanced, manualFiltering: true }));
    expect(Array.from(manual.order)).toEqual([0, 1, 2, 3]);
  });

  it('機能セットに advancedFilter が無ければ評価しない', () => {
    const { advancedFilter: _omit, ...features } = fullCoreFeatures;
    void _omit;
    const pipeline = createRowPipelineResolver<Row>(features);
    expect(Array.from(pipeline.resolveOrder(inputs(pipeline, { advancedFilter: advanced })).order)).toEqual([0, 1, 2, 3]);
  });

  it('serverSide の query に正規化して載せ、無い表の queryKey は 1.20 と同じ', () => {
    const base = { globalText: '', columnFilters: {}, sort: [] };
    expect(buildServerSideQuery(base)).toEqual({});
    expect(serializeServerSideQuery(buildServerSideQuery(base))).toBe('{"g":"","s":[],"c":[]}');
    const query = buildServerSideQuery({
      ...base,
      advancedFilter: { join: 'and', items: [...advanced.items, { columnKey: 'name', filter: { kind: 'text', value: ' ' } }] },
    });
    expect(query.advancedFilter).toEqual({ join: 'and', items: advanced.items });
    expect(serializeServerSideQuery(query)).toContain('"a":');
    expect(buildServerSideQuery({ ...base, advancedFilter: { join: 'and', items: [] } })).toEqual({});

    const pipeline = createRowPipelineResolver<Row>(fullCoreFeatures);
    const server = pipeline.resolveServerSideQuery({
      isServerSide: true,
      globalFilterEnabled: true,
      globalText: '',
      columnFilterEnabled: true,
      columnFilters: {},
      sortingEnabled: true,
      sort: [],
      advancedFilter: advanced,
    });
    expect(server.query.advancedFilter).toEqual(advanced);
    const disabled = pipeline.resolveServerSideQuery({
      isServerSide: true,
      globalFilterEnabled: true,
      globalText: '',
      columnFilterEnabled: false,
      columnFilters: {},
      sortingEnabled: true,
      sort: [],
      advancedFilter: advanced,
    });
    expect(disabled.query.advancedFilter).toBeUndefined();
  });
});

describe('相対日付のキー', () => {
  const today: GridAdvancedFilter = {
    join: 'and',
    items: [{ columnKey: 'date', filter: { kind: 'dateSet', condition: { mode: 'preset', preset: 'today' }, set: null } }],
  };

  it('詳細フィルターの日付のプリセットもキーに入れ、日が変われば変わる。列フィルターだけのキーは 1.20 と同じ', () => {
    expect(columnFiltersUseRelativeDate({}, today)).toBe(true);
    expect(columnFiltersUseRelativeDate({}, advanced)).toBe(false);
    const a = resolveRelativeDateFilterKey(columns, {}, '2026-12-14', today);
    const b = resolveRelativeDateFilterKey(columns, {}, '2026-12-15', today);
    expect(a).toMatch(/^@date#0=/);
    expect(a).not.toBe(b);
    expect(resolveRelativeDateFilterKey(columns, {}, '2026-12-14', advanced)).toBe('');
    const columnOnly = resolveRelativeDateFilterKey(
      columns,
      { date: { kind: 'dateSet', condition: { mode: 'preset', preset: 'today' }, set: null } },
      '2026-12-14',
    );
    expect(columnOnly.startsWith('date=')).toBe(true);
  });
});

describe('AI(ことばで絞り込み)は詳細フィルターを変えない', () => {
  const askOptions: GridAskOptions<Row> = { columns, now: new Date(2026, 11, 14) };
  const state = buildGridState({}, { globalText: '', columnFilters: {}, advancedFilter: advanced }, []);

  // 変更(1.21.0 の実アプリの点検 AF4-04): 残したことは使えなかった部分(dropped)ではなく kept で知らせる(refine でも)。
  it('replace でも refine でも残し、残したことを kept で知らせる(dropped には入れない)', () => {
    const replaced = readGridAskAnswer(
      { mode: 'replace', filters: [], sort: null, search: 'abc', hide: [], show: [], unsupported: null },
      state,
      askOptions,
    );
    if (!replaced.ok) throw new Error(replaced.message);
    expect(replaced.state.filters.advancedFilter).toEqual(advanced);
    expect(replaced.kept).toEqual([DEFAULT_GRID_ASK_LOCALE_TEXT.advancedFilterKept]);
    expect(replaced.dropped).not.toContain(DEFAULT_GRID_ASK_LOCALE_TEXT.advancedFilterKept);
    const refined = readGridAskAnswer(
      { mode: 'refine', filters: [], sort: null, search: 'abc', hide: [], show: [], unsupported: null },
      state,
      askOptions,
    );
    if (!refined.ok) throw new Error(refined.message);
    expect(refined.state.filters.advancedFilter).toEqual(advanced);
    expect(refined.kept).toEqual([DEFAULT_GRID_ASK_LOCALE_TEXT.advancedFilterKept]);
    expect(refined.dropped).not.toContain(DEFAULT_GRID_ASK_LOCALE_TEXT.advancedFilterKept);
    const plain = readGridAskAnswer(
      { mode: 'replace', filters: [], sort: null, search: 'abc', hide: [], show: [], unsupported: null },
      { ...state, filters: { globalText: '', columnFilters: {} } },
      askOptions,
    );
    if (!plain.ok) throw new Error(plain.message);
    expect(plain.kept).toEqual([]);
  });

  it('チップを外しても詳細フィルターは残る', () => {
    const withSearch = { ...state, filters: { ...state.filters, globalText: 'abc' } };
    const next = removeGridAskItem(withSearch, 'q');
    expect(next.filters.globalText).toBe('');
    expect(next.filters.advancedFilter).toEqual(advanced);
  });
});

describe('null の詳細フィルター', () => {
  it('filter/setAll の null はキーごと外す(状態に null を残さない)', () => {
    const s1 = gridUiReducer(
      createInitialGridUiState(),
      gridActions.setAllFilters({ globalText: '', columnFilters: {}, advancedFilter: null }),
    );
    expect('advancedFilter' in s1.filters).toBe(false);
    expect(buildGridState({}, { globalText: '', columnFilters: {}, advancedFilter: null }, []).filters).toEqual({
      globalText: '',
      columnFilters: {},
    });
  });
});