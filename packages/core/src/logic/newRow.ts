// 追加(1.10.0 / 入力行): 入力行(newRow)の小さな部品です(本体。入力行の口 RowModel.newRow は機能の部品
//   engine/newRowController が作り、ここは行モデルから読むだけの関数と、範囲の選択を入力行の外へ寄せる決まり)。
//   - 入力行は最後のビュー行で、getRow は undefined(データの行としては数えない = 件数・集計・コピー・検索・エクスポートに
//     入らない)。編集の経路だけが resolveEditRow で下書きの行を読みます。
//   - 範囲の選択・全選択・行の選択は入力行を含めません(入力行にはアクティブセルだけが入る)。
//   変更(後から読む入口 2026-12-17): 範囲の選択を寄せる決まりと空の入力行の文字は logic/newRowFeatureParts へ分けました。
import type { GridColumn, GridRowKey, RowModel } from '../model/gridTypes.unbound';
import { isColumnEditable } from '../utils/permissions';
import { isSyntheticColumnKey } from './detailRow';
import { resolveStaticColumnEditor } from './columnEditor';

// 入力行の行キー(React の key・編集の同一性・確定の後の移動先・まだ行の無い入力行の getRowKey)。利用側のキーと重ならない
//   文字にしてあります。入力行に行(createRow で作った行 / 下書き)があるときの getRowKey は、その行の rowKeyGetter の値です
//   (renderCell / canEditCell / cellClassName の ctx.rowKey。行になった後も同じキー)。
export const NEW_ROW_KEY: GridRowKey = '__ssg_new_row__';

// 入力行のビュー行か。
export const isNewRowAt = <T extends object,>(rowModel: Pick<RowModel<T>, 'newRow'>, viewIndex: number): boolean =>
  rowModel.newRow !== undefined && rowModel.newRow.index === viewIndex;

// 編集に使う行(データの行。入力行なら下書き / createRow で作った行)。入力行で初めて編集するときに createRow を 1 回呼びます。
//   columnEditable に false を渡すと(列が編集できない)、入力行でも createRow を呼ばずに今の行(無ければ undefined)を返します。
export const resolveEditRow = <T extends object,>(
  rowModel: Pick<RowModel<T>, 'getRow' | 'newRow'>,
  viewIndex: number,
  columnEditable = true,
): T | undefined => {
  const row = rowModel.getRow(viewIndex) as T | undefined;
  if (row !== undefined || !isNewRowAt(rowModel, viewIndex)) {
    return row;
  }
  return columnEditable ? rowModel.newRow?.ensureRow() : rowModel.newRow?.peekRow();
};

// 表示に使う行(createRow を呼ばない)。入力行は下書きか作った行、無ければ undefined。
export const peekEditRow = <T extends object,>(
  rowModel: Pick<RowModel<T>, 'getRow' | 'newRow'>,
  viewIndex: number,
): T | undefined => {
  const row = rowModel.getRow(viewIndex) as T | undefined;
  if (row !== undefined || !isNewRowAt(rowModel, viewIndex)) {
    return row;
  }
  return rowModel.newRow?.peekRow();
};

// 範囲で選べる行の数(入力行を除く)。全選択・「表の全体を選んでいるか」に使います。
export const getSelectableRowCount = <T extends object,>(rowModel: Pick<RowModel<T>, 'getRowCount' | 'newRow'>): number =>
  rowModel.newRow !== undefined ? rowModel.newRow.index : rowModel.getRowCount();

// 入力行の最初の編集できる列(合成列を飛ばし、グリッドの readOnly と列の editable / readOnly で決める。無ければ -1)。
//   focusNewRow() と、下書きの行の最後の列の Tab で次の入力行へ移る先に使います。
export const resolveFirstEditableColIndex = <T extends object,>(columns: readonly GridColumn<T>[], readOnly: boolean | undefined): number =>
    columns.findIndex(
    (column) =>
      !isSyntheticColumnKey(column.key) &&
      // 変更(1.11.0 / 行ごとのエディタ): 行の無い所なので、列の editor で決めます(editorForRow は見ない)。
      resolveStaticColumnEditor(column)?.type !== 'checkbox' &&
      isColumnEditable(readOnly, column),
  );