// Solid 版の /lazy(2.1.0): 全部入りと同じ props・ハンドル・型の SpreadsheetGrid と、後から読む機能を先に読む preloadGridFeatures
//   (React 版の type-tests/src/lazy.tsx と同じ)。
import { SpreadsheetGrid as FullGrid } from '@ishibashi0112/spreadsheet-grid-solid';
import type { SpreadsheetGridProps as FullProps } from '@ishibashi0112/spreadsheet-grid-solid';
import {
  SpreadsheetGrid,
  numberFormatter,
  preloadGridFeatures,
  preloadGridPopups,
  restoreColumnsFromState,
} from '@ishibashi0112/spreadsheet-grid-solid/lazy';
import type {
  GridColumn,
  GridFeatureName,
  SpreadsheetGridHandle,
  SpreadsheetGridProps,
} from '@ishibashi0112/spreadsheet-grid-solid/lazy';
import { assertType, expectAssignable, type Equal } from './expect.js';

type Row = { id: number; name: string; amount: number };

// props の型と部品の型は全部入りと同じもの
assertType<Equal<SpreadsheetGridProps<Row>, FullProps<Row>>>();
assertType<Equal<typeof SpreadsheetGrid, typeof FullGrid>>();

// preloadGridFeatures は機能のキーの配列(省略可)を受けて Promise<void> を返す
assertType<Equal<ReturnType<typeof preloadGridFeatures>, Promise<void>>>();
export const all = preloadGridFeatures();
export const some = preloadGridFeatures(['find', 'pagination']);
// 最初から入っている機能の名前も渡せる(何もしない)
export const builtIn = preloadGridFeatures(['filtering']);
expectAssignable<GridFeatureName>('treeData');
// @ts-expect-error 機能のキーではない名前
preloadGridFeatures(['charts']);
// @ts-expect-error 配列ではない
preloadGridFeatures('find');
export const popups: Promise<void> = preloadGridPopups();

const columns: GridColumn<Row>[] = [
  { key: 'name', title: '名前', width: 160, editor: { type: 'text' } },
  { key: 'amount', title: '金額', width: 120, valueFormatter: numberFormatter(), conditionalFormat: { dataBar: {} } },
];
export const restored = restoreColumnsFromState(columns, undefined);

export function LazyGrid(props: { rows: Row[] }) {
  let handle: SpreadsheetGridHandle<Row> | undefined;
  return (
    <SpreadsheetGrid
      ref={(value) => {
        handle = value;
      }}
      rows={props.rows}
      columns={columns}
      rowKeyGetter={(row) => row.id}
      find
      pagination={{ pageSize: 20 }}
      onRowsChange={() => handle?.focus()}
      // @ts-expect-error 全部入りと同じく、知らない prop は型エラー
      notAProp
    />
  );
}