// 追加(2.2.0 / エージェントの道具を広げる): ハンドルの getCapabilities() を確かめます。React 版の
//   SpreadsheetGrid.capabilities.integration.test.tsx と同じ場面です(処理は core engine/gridApi)。
import { afterEach, beforeAll, describe, expect, it } from 'vitest';
import { createSignal, flush } from 'solid-js';
import { cleanup, render } from '@solidjs/testing-library';
import { installJsdomLayoutStubs } from '@ishibashi0112/spreadsheet-grid-core/testing';
import {
  SpreadsheetGrid,
  advancedFilterFeature,
  createSpreadsheetGrid,
  filteringFeature,
  toolPanelFeature,
  type GridCapabilities,
  type GridColumn,
  type SpreadsheetGridHandle,
} from './index';

type Row = { id: number; name: string; group: string; parent: number | null };

const columns: GridColumn<Row>[] = [
  { key: 'name', title: '名前', width: 120 },
  { key: 'group', title: '区分', width: 100 },
];
const rows: Row[] = [
  { id: 1, name: 'a', group: 'x', parent: null },
  { id: 2, name: 'b', group: 'y', parent: 1 },
  { id: 3, name: 'c', group: 'x', parent: null },
];

const NONE: GridCapabilities = {
  columnFilters: false,
  filterConditions: 1,
  advancedFilter: false,
  search: false,
  sort: false,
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
};

beforeAll(() => {
  installJsdomLayoutStubs({ width: 800, height: 400 });
});
afterEach(() => {
  cleanup();
});

describe('getCapabilities()', () => {
  it('既定の全部入りの表は、列フィルター・全体の検索・並べ替えだけが効いている', () => {
    let grid!: SpreadsheetGridHandle<Row>;
    render(() => <SpreadsheetGrid<Row> ref={grid} columns={columns} rows={rows} />);
    flush();
    // rowKeyGetter の無い表の行のキーは行の位置(行を足す・消すとずれる。2.2.0 の実アプリの点検 D3-01)。
    expect(grid.getCapabilities()).toEqual({ ...NONE, columnFilters: true, search: true, sort: true, stableRowKeys: false });
  });

  it('props で有効にした機能が true になり、prop を変えると追いつく', () => {
    let grid!: SpreadsheetGridHandle<Row>;
    const [on, setOn] = createSignal(true);
    render(() => (
      <SpreadsheetGrid<Row>
        ref={grid}
        columns={columns}
        rows={rows}
        rowKeyGetter={(row) => row.id}
        onRowsChange={() => {}}
        enableColumnFilter={on()}
        enableGlobalFilter={on()}
        enableSorting={on()}
        filterConditions={2}
        enableAdvancedFilter
        pagination={on()}
        detailRow={on() ? { render: () => null } : undefined}
        columnGroups={on() ? [{ key: 'g', title: 'グループ', children: ['name', 'group'] }] : undefined}
        trackChanges={on()}
        enableRowSelection
        rowSelectionMode={on() ? 'single' : 'multiple'}
        readOnly={on()}
      />
    ));
    flush();
    expect(grid.getCapabilities()).toEqual({
      ...NONE,
      columnFilters: true,
      filterConditions: 2,
      advancedFilter: true,
      search: true,
      sort: true,
      pagination: true,
      detailRows: true,
      columnGroups: true,
      changeTracking: true,
      rowSelection: 'single',
      readOnly: true,
      // 行を消せる表(readOnly の間も true で、メソッドが 'readOnly' を返す。2.2.0 の見直し R2-06)。
      deleteRows: true,
    });
    setOn(false);
    flush();
    // 列フィルターが無ければ詳細フィルターも 2 つ目の条件も効かない(R2-03)。onRowsChange があれば行を消せる。
    expect(grid.getCapabilities()).toEqual({ ...NONE, rowSelection: 'multiple', deleteRows: true });
  });

  it('ツリーデータ・行グルーピング・loading', () => {
    let grid!: SpreadsheetGridHandle<Row>;
    const [tree, setTree] = createSignal(true);
    render(() => (
      <SpreadsheetGrid<Row>
        ref={grid}
        columns={tree() ? columns : [columns[0]!, { ...columns[1]!, rowGroup: true }]}
        rows={rows}
        rowKeyGetter={(row) => row.id}
        treeData={tree() ? { getParentKey: (row) => row.parent, column: 'name' } : undefined}
        loading={!tree()}
      />
    ));
    flush();
    expect(grid.getCapabilities().treeData).toBe(true);
    expect(grid.getCapabilities().rowGroups).toBe(false);
    setTree(false);
    flush();
    const caps = grid.getCapabilities();
    expect(caps.treeData).toBe(false);
    expect(caps.rowGroups).toBe(true);
    expect(caps.readOnly).toBe(true);
  });

  it('外したグリッドのハンドルは何も使えない(読み取り専用。R2-09)', () => {
    let grid!: SpreadsheetGridHandle<Row>;
    const { unmount } = render(() => <SpreadsheetGrid<Row> ref={grid} columns={columns} rows={rows} pagination />);
    flush();
    expect(grid.getCapabilities().pagination).toBe(true);
    unmount();
    expect(grid.getCapabilities()).toEqual({ ...NONE, readOnly: true });
  });

  it('createSpreadsheetGrid で機能を入れていなければ、prop を書いても false', () => {
    const Minimal = createSpreadsheetGrid({ features: {} });
    let grid!: SpreadsheetGridHandle<Row>;
    render(() => (
      <Minimal<Row>
        ref={grid}
        columns={columns}
        rows={rows}
        rowKeyGetter={(row) => row.id}
        onRowsChange={() => {}}
        enableAdvancedFilter
        pagination
        trackChanges
      />
    ));
    flush();
    expect(grid.getCapabilities()).toEqual({ ...NONE, sort: true, deleteRows: true });

    const WithAdvanced = createSpreadsheetGrid({
      features: { filtering: filteringFeature, toolPanel: toolPanelFeature, advancedFilter: advancedFilterFeature },
    });
    let grid2!: SpreadsheetGridHandle<Row>;
    render(() => <WithAdvanced<Row> ref={grid2} columns={columns} rows={rows} enableAdvancedFilter />);
    flush();
    expect(grid2.getCapabilities()).toEqual({
      ...NONE,
      columnFilters: true,
      advancedFilter: true,
      search: true,
      sort: true,
      stableRowKeys: false,
    });
  });
});