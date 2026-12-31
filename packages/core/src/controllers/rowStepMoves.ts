// 追加(2.12.0 / アクセシビリティ): 引かずに行を動かす操作(右クリックの「行を上へ動かす」「行を下へ動かす」と Alt+Shift+↑ / ↓)
//   です(React 版・Solid 版で共有)。動かせる条件は行のドラッグと同じです(並べ替え・絞り込みの間は動かさない・isRowDraggable・
//   canDropRow・ラベル行と入力行は動かさない・ページの中だけ)。確定もドラッグで離したときと同じ口(commitRowMove)を通すので、
//   元に戻す・onRowMove・動かした行を選ぶところまで同じです。行のドラッグの機能が使うので、/lazy は中身と一緒に後から読みます。
import { formatLocaleText, type FeatureLocaleText } from '../logic/localeText';
import type { DEFAULT_ROW_DRAG_LOCALE_TEXT } from '../logic/localeTextOptionalFeatures';
import { resolveRowDragLabel } from '../logic/rowDragTarget';
import { countDataRowsInRange } from '../logic/rowInsertDelete';
import type { RowModel } from '../model/gridTypes.core';
import type { GridColumn, SpreadsheetGridProps } from '../model/gridTypes.unbound';
import { announce } from './liveAnnouncer';

export type RowStepDirection = 'up' | 'down';

export type RowStepMoveInput<T extends object> = {
  // 行を動かせる状態か(並べ替え・絞り込みの間は false)。
  operable: boolean;
  // 差分の表示で削除の行を出しているために動かせないか。
  blockedByRemovedRows: boolean;
  // 番号はどれもページの中の番号です(行モデルと同じ)。
  rowModel: RowModel<T>;
  visibleColumns: readonly GridColumn<T>[];
  isRowDraggable: SpreadsheetGridProps<T>['isRowDraggable'];
  // 落とせるか(logic/rowDragTarget の createRowDropCheck。無ければどこへでも)。
  canDropAt: ((fromIndex: number, slot: number) => boolean) | undefined;
  commitRowMove: (fromIndex: number, toIndex: number) => void;
  gridRootRef: { readonly current: HTMLElement | null } | undefined;
  localeTexts: object;
};

// 隣に置けないとき(canDropRow が false)に、その先の置ける所を探す行の数の上限。
const SCAN_LIMIT = 1000;

// 動かした後の番号(その向きでいちばん近い、置ける所)。動かせなければ null。
const resolve = <T extends object,>(
  { operable, rowModel, isRowDraggable, canDropAt }: RowStepMoveInput<T>,
  viewIndex: number,
  direction: RowStepDirection,
): number | null => {
  const lastIndex = (rowModel.newRow?.index ?? rowModel.getRowCount()) - 1;
  if (!operable || viewIndex < 0 || viewIndex > lastIndex || rowModel.getLabelRow?.(viewIndex) !== undefined) {
    return null;
  }
  const row = rowModel.getRow(viewIndex);
  if (
    row === undefined ||
    isRowDraggable?.(row, {
      rowKey: rowModel.getRowKey(viewIndex),
      sourceRowIndex: rowModel.getSourceIndex(viewIndex),
    }) === false
  ) {
    return null;
  }
  const step = direction === 'up' ? -1 : 1;
  for (let distance = 1; distance <= SCAN_LIMIT; distance += 1) {
    const toIndex = viewIndex + step * distance;
    if (toIndex < 0 || toIndex > lastIndex) {
      return null;
    }
    // 落とす位置は行と行の間の番号(その行の上)で渡します。
    if (canDropAt === undefined || canDropAt(viewIndex, direction === 'up' ? toIndex : toIndex + 1)) {
      return toIndex;
    }
  }
  return null;
};

// 動かして、着いた行の番号(画面の行番号と同じ = ラベル行を数えない)を読み上げます。動かせないときは理由を読み上げます。
const run = <T extends object,>(input: RowStepMoveInput<T>, viewIndex: number, direction: RowStepDirection): void => {
  const texts = input.localeTexts as FeatureLocaleText<typeof DEFAULT_ROW_DRAG_LOCALE_TEXT>;
  const { rowModel, visibleColumns, commitRowMove, gridRootRef } = input;
  const toIndex = resolve(input, viewIndex, direction);
  if (toIndex === null) {
    announce(
      gridRootRef?.current ?? null,
      input.operable
        ? texts.rowMoveBlocked
        : input.blockedByRemovedRows
          ? texts.dragRowDisabledRemoved
          : texts.dragRowDisabled,
    );
    return;
  }
  // 着く行の番号は動かす前の並びで数えます(下へは間の行が 1 つずつ上がるので、着く位置までの行の数と同じ)。
  const position =
    (rowModel.pageStart ?? 0) +
    (direction === 'down'
      ? countDataRowsInRange(rowModel, 0, toIndex)
      : toIndex === 0
        ? 1
        : countDataRowsInRange(rowModel, 0, toIndex - 1) + 1);
  const row = resolveRowDragLabel(rowModel, visibleColumns, viewIndex, texts.dragRowLabel);
  commitRowMove(viewIndex, toIndex);
  announce(gridRootRef?.current ?? null, formatLocaleText(texts.rowMoved, { row, position }));
};

export const ROW_STEP_MOVES = { resolve, run };
export type RowStepMoves = typeof ROW_STEP_MOVES;