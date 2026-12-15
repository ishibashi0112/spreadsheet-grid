// グリッドを包む汎用の部品(S4-06)。部品と `SpreadsheetGridProps<T>` ・同じ `T` を受ける公開の型の型引数は `T extends object`
//   (2.0.0 から。1.x の `SpreadsheetGridProps<T>` には制約が無く、`<T>` の包み部品はグリッドへ渡す所で TS2322 だった)。
//   包む部品も `<T extends object>` で書きます。
import { SpreadsheetGrid } from '@ishibashi0112/spreadsheet-grid';
import type { GridColumn, SpreadsheetGridProps } from '@ishibashi0112/spreadsheet-grid';

export function CompactGrid<T extends object>(props: SpreadsheetGridProps<T>) {
  return <SpreadsheetGrid rowHeight={32} {...props} />;
}

// 2.0.0 から SpreadsheetGridProps<T> も T extends object なので、制約の無い <T> は宣言の所で型エラーになる。
// @ts-expect-error SpreadsheetGridProps の型引数は T extends object
export function LooseGrid<T>(props: SpreadsheetGridProps<T>) {
  // @ts-expect-error グリッドへ渡す所も型エラー(T が object とは限らない)
  return <SpreadsheetGrid {...props} />;
}

// 同じ T を受ける公開の型(GridColumn<T> など)も同じ制約。
// @ts-expect-error GridColumn の型引数は T extends object
export type LooseColumns<T> = GridColumn<T>[];
// @ts-expect-error 行はオブジェクト(数や文字の行は使えない)
export type NumberRowProps = SpreadsheetGridProps<number>;

type Row = { id: string; name: string };
export const useCompactGrid = (rows: Row[]) => (
  <CompactGrid rows={rows} columns={[{ key: 'name', title: '名前', width: 160 }]} rowKeyGetter={(row) => row.id} />
);