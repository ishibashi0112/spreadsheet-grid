// 追加(2.2.0 / エージェントの道具を広げる): ハンドルの getCapabilities() が、props と機能のセットで今の表で効いている機能を
//   返すことを確かめます(AI エージェントの道具が使える操作を決めるのに使う)。
// @vitest-environment jsdom
import { describe, it, expect, beforeAll, afterEach } from 'vitest';
import { render, cleanup, act } from '@testing-library/react';
import { createRef } from 'react';

import { SpreadsheetGrid } from './SpreadsheetGrid';
import { createSpreadsheetGrid } from './createSpreadsheetGrid';
import { filteringFeature, toolPanelFeature, advancedFilterFeature } from './lite';
import type { GridCapabilities, GridColumn, SpreadsheetGridHandle } from './model/gridTypes';
import { installJsdomLayoutStubs } from '@ishibashi0112/spreadsheet-grid-core/testing';

beforeAll(() => {
  installJsdomLayoutStubs({ width: 800, height: 400 });
});
afterEach(() => {
  cleanup();
});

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

describe('getCapabilities()', () => {
  it('既定の全部入りの表は、列フィルター・全体の検索・並べ替えだけが効いている', () => {
    const ref = createRef<SpreadsheetGridHandle<Row>>();
    render(<SpreadsheetGrid<Row> ref={ref} columns={columns} rows={rows} />);
    // rowKeyGetter の無い表の行のキーは行の位置(行を足す・消すとずれる。2.2.0 の実アプリの点検 D3-01)。
    expect(ref.current?.getCapabilities()).toEqual({ ...NONE, columnFilters: true, search: true, sort: true, stableRowKeys: false });
  });

  it('props で有効にした機能が true になり、prop を外すと false に戻る', () => {
    const ref = createRef<SpreadsheetGridHandle<Row>>();
    const props = {
      ref,
      rows,
      rowKeyGetter: (row: Row) => row.id,
      onRowsChange: () => {},
      filterConditions: 2 as const,
      enableAdvancedFilter: true,
      pagination: true,
      detailRow: { render: () => null },
      columnGroups: [{ key: 'g', title: 'グループ', children: ['name', 'group'] }],
      trackChanges: true,
      enableRowSelection: true,
      rowSelectionMode: 'single' as const,
      readOnly: true,
    };
    const { rerender } = render(<SpreadsheetGrid<Row> {...props} columns={columns} />);
    expect(ref.current?.getCapabilities()).toEqual({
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
    act(() => {
      rerender(
        <SpreadsheetGrid<Row>
          ref={ref}
          rows={rows}
          columns={columns}
          enableColumnFilter={false}
          enableGlobalFilter={false}
          enableSorting={false}
          enableAdvancedFilter
          enableRowSelection
        />,
      );
    });
    // 列フィルターが無ければ詳細フィルターも効かない。rowSelectionMode の既定は 'multiple'。
    expect(ref.current?.getCapabilities()).toEqual({ ...NONE, rowSelection: 'multiple', stableRowKeys: false });
  });

  it('ツリーデータ・行グルーピング・loading', () => {
    const ref = createRef<SpreadsheetGridHandle<Row>>();
    const { rerender } = render(
      <SpreadsheetGrid<Row>
        ref={ref}
        columns={columns}
        rows={rows}
        rowKeyGetter={(row) => row.id}
        treeData={{ getParentKey: (row) => row.parent, column: 'name' }}
      />,
    );
    expect(ref.current?.getCapabilities().treeData).toBe(true);
    expect(ref.current?.getCapabilities().rowGroups).toBe(false);
    act(() => {
      rerender(
        <SpreadsheetGrid<Row>
          ref={ref}
          columns={[columns[0]!, { ...columns[1]!, rowGroup: true }]}
          rows={rows}
          rowKeyGetter={(row) => row.id}
          loading
        />,
      );
    });
    const caps = ref.current?.getCapabilities();
    expect(caps?.treeData).toBe(false);
    expect(caps?.rowGroups).toBe(true);
    expect(caps?.readOnly).toBe(true);
  });

  it('外したグリッドのハンドルは何も使えない(読み取り専用。R2-09)', () => {
    const ref = createRef<SpreadsheetGridHandle<Row>>();
    const { unmount } = render(<SpreadsheetGrid<Row> ref={ref} columns={columns} rows={rows} pagination />);
    const handle = ref.current!;
    expect(handle.getCapabilities().pagination).toBe(true);
    unmount();
    expect(handle.getCapabilities()).toEqual({ ...NONE, readOnly: true });
  });

  it('/lite で機能を入れていなければ、prop を書いても false', () => {
    const Minimal = createSpreadsheetGrid({ features: {} });
    const ref = createRef<SpreadsheetGridHandle<Row>>();
    render(
      <Minimal<Row>
        ref={ref}
        columns={columns}
        rows={rows}
        rowKeyGetter={(row) => row.id}
        onRowsChange={() => {}}
        enableAdvancedFilter
        pagination
        trackChanges
        filterConditions={2}
      />,
    );
    // 機能の無い prop の開発時の警告は useUnregisteredFeatureWarnings のテストで見る。列フィルターが無い表は 2 つ目の条件も
    //   使えない(filterConditions は 1。2.2.0 の別視点のレビュー R2-03)。
    expect(ref.current?.getCapabilities()).toEqual({ ...NONE, sort: true, deleteRows: true });

    const WithAdvanced = createSpreadsheetGrid({
      features: { filtering: filteringFeature, toolPanel: toolPanelFeature, advancedFilter: advancedFilterFeature },
    });
    const ref2 = createRef<SpreadsheetGridHandle<Row>>();
    render(<WithAdvanced<Row> ref={ref2} columns={columns} rows={rows} enableAdvancedFilter />);
    expect(ref2.current?.getCapabilities()).toEqual({
      ...NONE,
      columnFilters: true,
      advancedFilter: true,
      search: true,
      sort: true,
      stableRowKeys: false,
    });
  });
});