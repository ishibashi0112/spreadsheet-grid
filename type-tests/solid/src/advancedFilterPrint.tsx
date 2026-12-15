// 1.21.0 で足した詳細フィルター(enableAdvancedFilter・GridFilterState.advancedFilter・applyState・ハンドルの
//   openAdvancedFilter)と印刷(ハンドルの print・printShortcut)の Solid 版の型。React 版と同じ書き方が通り、間違いが型エラーに
//   なることを確かめます。
import { SpreadsheetGrid, advancedFilterFeature, createSpreadsheetGrid, printFeature } from '@ishibashi0112/spreadsheet-grid-solid';
import type {
  GridAdvancedFilter,
  GridColumn,
  GridPrintResult,
  SpreadsheetGridHandle,
} from '@ishibashi0112/spreadsheet-grid-solid';
import { assertType, type Equal } from './expect.js';

type Order = { id: number; area: string; amount: number };

declare const flag: boolean;

let handle: SpreadsheetGridHandle<Order> | undefined;

const columns: GridColumn<Order>[] = [
  { key: 'area', title: '地域', width: 100, filterType: 'set' },
  { key: 'amount', title: '金額', width: 120, filterType: 'number' },
];

const filter: GridAdvancedFilter = {
  join: 'or',
  items: [
    { columnKey: 'area', filter: { kind: 'set', values: ['東京'] }, not: flag },
    { join: 'and', items: [{ columnKey: 'amount', filter: { kind: 'number', raw: '>=300', parsed: { mode: 'comparison', operator: '>=', value: 300 } } }] },
  ],
};

export const run = async () => {
  handle?.applyState({ filters: { advancedFilter: filter } });
  handle?.applyState({ filters: { advancedFilter: null } });
  handle?.openAdvancedFilter();
  const result = await handle?.print({ scope: 'page', title: '受注', summary: flag ? undefined : false });
  assertType<Equal<typeof result, GridPrintResult | undefined>>();
  // @ts-expect-error scope は 'view' | 'selection' | 'page'
  await handle?.print({ scope: 'all' });
  return result;
};

export const grid = () => (
  <SpreadsheetGrid<Order>
    rows={[]}
    onRowsChange={() => undefined}
    columns={columns}
    enableAdvancedFilter
    printShortcut={flag ? undefined : true}
    ref={(h: SpreadsheetGridHandle<Order>) => (handle = h)}
  />
);
// @ts-expect-error enableAdvancedFilter は boolean
export const badEnable = () => <SpreadsheetGrid<Order> rows={[]} columns={columns} enableAdvancedFilter="yes" />;

export const LiteGrid = createSpreadsheetGrid({ features: { advancedFilter: advancedFilterFeature, print: printFeature } });
export const lite = (rows: Order[]) => <LiteGrid rows={rows} columns={columns} enableAdvancedFilter printShortcut />;