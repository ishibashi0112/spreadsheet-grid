// 1.21.0 で足した詳細フィルター(enableAdvancedFilter・GridFilterState.advancedFilter・applyState・ServerSideQuery の
//   advancedFilter・ハンドルの openAdvancedFilter)と印刷(ハンドルの print・printShortcut)、/lite の advancedFilterFeature /
//   printFeature の型。正しい書き方が通り、間違いが型エラーになることを確かめます(`exactOptionalPropertyTypes` でも)。
import { useRef } from 'react';
import { SpreadsheetGrid } from '@ishibashi0112/spreadsheet-grid';
import {
  advancedFilterFeature,
  createSpreadsheetGrid,
  printFeature,
  standardFeatures,
  type GridFeature,
} from '@ishibashi0112/spreadsheet-grid/lite';
import type {
  ColumnFilterJoin,
  GridAdvancedFilter,
  GridAdvancedFilterCondition,
  GridAdvancedFilterGroup,
  GridAdvancedFilterItem,
  GridColumn,
  GridPrintOptions,
  GridPrintResult,
  GridPrintScope,
  GridPrintStatus,
  ServerSideQuery,
  SpreadsheetGridHandle,
} from '@ishibashi0112/spreadsheet-grid';
import { assertType, type Equal } from './expect.js';

type Order = { id: number; area: string; amount: number; product: string };

declare const flag: boolean;

assertType<Equal<typeof advancedFilterFeature, GridFeature<'advancedFilter'>>>();
assertType<Equal<typeof printFeature, GridFeature<'print'>>>();
assertType<Equal<GridAdvancedFilter, GridAdvancedFilterGroup>>();
assertType<Equal<GridAdvancedFilterItem, GridAdvancedFilterCondition | GridAdvancedFilterGroup>>();
assertType<Equal<GridAdvancedFilterGroup['join'], ColumnFilterJoin>>();
assertType<Equal<GridPrintScope, 'view' | 'selection' | 'page'>>();
assertType<Equal<GridPrintStatus, 'opened' | 'cancelled' | 'tooMany' | 'empty' | 'unavailable'>>();
assertType<Equal<GridPrintResult, { status: GridPrintStatus; rowCount: number }>>();
assertType<Equal<ServerSideQuery['advancedFilter'], GridAdvancedFilter | undefined>>();

const columns: GridColumn<Order>[] = [
  { key: 'area', title: '地域', width: 100, filterType: 'set' },
  { key: 'amount', title: '金額', width: 120, filterType: 'numberSet' },
  { key: 'product', title: '商品', width: 160, filterType: 'text' },
];

// 地域が東京 または (金額が 300,000 以上 かつ 商品に「PC」を含まない)
const filter: GridAdvancedFilter = {
  join: 'or',
  items: [
    { columnKey: 'area', filter: { kind: 'set', values: ['東京'] } },
    {
      join: 'and',
      items: [
        { columnKey: 'amount', filter: { kind: 'numberSet', condition: { mode: 'comparison', operator: '>=', value: 300000 }, set: null } },
        { columnKey: 'product', filter: { kind: 'text', value: 'PC' }, not: flag ? undefined : true },
      ],
    },
  ],
};

export function useAdvancedFilterPrint() {
  const ref = useRef<SpreadsheetGridHandle<Order>>(null);
  const run = async () => {
    ref.current?.applyState({ filters: { advancedFilter: filter } });
    ref.current?.applyState({ filters: { advancedFilter: null } });
    ref.current?.applyState({ filters: { advancedFilter: undefined } });
    ref.current?.openAdvancedFilter();
    const state = ref.current?.getState();
    assertType<Equal<NonNullable<typeof state>['filters']['advancedFilter'], GridAdvancedFilter | null | undefined>>();

    const options: GridPrintOptions = {
      scope: flag ? undefined : 'selection',
      title: '受注一覧',
      summary: false,
      orientation: 'landscape',
      columns: ['area', 'amount'],
      includeColumnGroups: undefined,
      includeTotalRow: false,
    };
    const result = await ref.current?.print(options);
    assertType<Equal<typeof result, GridPrintResult | undefined>>();
    await ref.current?.print();
    // @ts-expect-error scope は 'view' | 'selection' | 'page'
    await ref.current?.print({ scope: 'all' });
    // @ts-expect-error orientation は 'portrait' | 'landscape'
    await ref.current?.print({ orientation: 'wide' });
    return result?.status;
  };
  const grid = (
    <SpreadsheetGrid<Order>
      ref={ref}
      rows={[]}
      onRowsChange={() => undefined}
      columns={columns}
      enableAdvancedFilter={flag ? undefined : true}
      printShortcut
      onFiltersChange={(filters) => {
        assertType<Equal<typeof filters.advancedFilter, GridAdvancedFilter | null | undefined>>();
      }}
    />
  );
  return { grid, run };
}

// @ts-expect-error join は 'and' | 'or'
export const badJoin: GridAdvancedFilter = { join: 'xor', items: [] };
// @ts-expect-error 条件の filter は列フィルターの記述子
export const badCondition: GridAdvancedFilterCondition = { columnKey: 'area', filter: { kind: 'set', value: '東京' } };
// @ts-expect-error enableAdvancedFilter は boolean
export const badEnable = <SpreadsheetGrid<Order> rows={[]} columns={columns} enableAdvancedFilter="yes" />;
// @ts-expect-error printShortcut は boolean
export const badShortcut = <SpreadsheetGrid<Order> rows={[]} columns={columns} printShortcut="ctrl+p" />;

// /lite の機能の部品
const LiteGrid = createSpreadsheetGrid({ features: { ...standardFeatures, advancedFilter: advancedFilterFeature, print: printFeature } });
export const lite = <LiteGrid rows={[] as Order[]} columns={columns} enableAdvancedFilter printShortcut />;
// @ts-expect-error 違うキーへは入れられない
export const badLite = createSpreadsheetGrid({ features: { print: advancedFilterFeature } });