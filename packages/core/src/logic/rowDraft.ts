// 追加(2.10.0 / カード表示): 1 行の下書き(元の行 + 直した欄)の決まりです。行単位の編集(engine/rowEditController)と、カードの
//   編集画面(logic/cardForm)が同じ決まりで下書きを作り、元の行を探します(どちらも本体には入れない)。
import type { GridColumn, GridRowKey, RowModel } from '../model/gridTypes.unbound';
import { getCellValue, setCellValue } from '../utils/permissions';

// 直した欄(列の欄は column、fillRow の項目は key)。挿入の順に重ねます(後の書き込みが勝つ)。from は fillRow を書いた列のキー
//   (カードの編集画面だけ。その列の直しを外すときに一緒に外す)。
export type RowDraftOp<T extends object> =
  | { kind: 'column'; column: GridColumn<T>; value: unknown }
  | { kind: 'field'; key: string; value: unknown; from?: string };

export const columnOpId = (columnKey: string): string => `c\u0000${columnKey}`;

export const rowDraftOpId = <T extends object,>(op: RowDraftOp<T>): string =>
  op.kind === 'column' ? columnOpId(op.column.key) : `f\u0000${op.key}`;

export const applyRowDraftOps = <T extends object,>(row: T, ops: Iterable<RowDraftOp<T>>): T => {
  let next = row;
  for (const op of ops) {
    next =
      op.kind === 'column'
        ? setCellValue(next, op.column, op.value)
        : ({ ...(next as object), [op.key]: op.value } as T);
  }
  return next;
};

export const rowDraftOpDiffers = <T extends object,>(row: T, op: RowDraftOp<T>): boolean =>
  op.kind === 'column'
    ? !Object.is(getCellValue(row, op.column), op.value)
    : !Object.is((row as Record<string, unknown>)[op.key], op.value);

// 下書きの元の行を探すのに覚えておくこと。
export type RowDraftOrigin<T extends object> = {
  rowKey: GridRowKey;
  // 最後に見た表示の番号(行モデルの番号。無ければ -1)・元の行・rows の番号・そのときの rows の長さ。
  viewRow: number;
  lastRow: T;
  sourceIndex: number;
  rowsLength: number;
};

// 下書きの元の行の、rows の番号(無ければ -1。clientSide)。
export const findRowDraftSourceIndex = <T extends object,>(
  rows: readonly T[],
  rowModel: Pick<RowModel<T>, 'getSourceIndex'>,
  rowKeyGetter: ((row: T, index: number) => GridRowKey) | undefined,
  origin: RowDraftOrigin<T>,
): number => {
  if (rowKeyGetter === undefined) {
    // 修正(1.20.0 の見直し QA-1): rowKeyGetter の無い表は行のキーが rows の番号で、上に行を足す・消すと同じ番号に別の行が
    //   来る(下書きを別の行へ保存していた)。行のオブジェクトで見分け、見つからないときに同じ番号の行を同じ行とみなすのは、
    //   rows の長さが変わっていない(外から行の値を変えた)ときだけ。
    if (rows[origin.sourceIndex] === origin.lastRow) {
      return origin.sourceIndex;
    }
    const found = rows.indexOf(origin.lastRow);
    if (found >= 0) {
      return found;
    }
    return rows.length === origin.rowsLength && origin.sourceIndex >= 0 && origin.sourceIndex < rows.length ? origin.sourceIndex : -1;
  }
  if (origin.viewRow >= 0) {
    const index = rowModel.getSourceIndex(origin.viewRow);
    const row = index === undefined ? undefined : rows[index];
    if (index !== undefined && row !== undefined && Object.is(rowKeyGetter(row, index), origin.rowKey)) {
      return index;
    }
  }
  for (let index = 0; index < rows.length; index += 1) {
    const row = rows[index];
    if (row !== undefined && Object.is(rowKeyGetter(row, index), origin.rowKey)) {
      return index;
    }
  }
  return -1;
};