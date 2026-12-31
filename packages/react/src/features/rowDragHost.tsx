// 追加(後から読む入口 2026-12-17 段 4): 行ドラッグによる並べ替え(enableRowDrag)の機能のうち、シェルが決まった位置で呼ぶ hook
//   です(features/rowDrag.tsx から移した。中の hook の順番は前と同じ)。コントローラと判定・ラベルの関数は機能の中身(impl)
//   から受けます。全部入りと /lite は features/rowDrag.tsx の部品が中身を渡して呼び、入口 /lazy は中身なしの部品
//   (rowDragHostFeature)で始めて、enableRowDrag の表になったら中身つきの部品へ差し替えます(同じ hook を同じ順番で呼ぶので
//   表を作り直さない。中身が届くまでは掴み手を押しても何もしない)。このモジュールは中身(core の rowDragController と
//   logic/rowDragTarget・文言)を値として import しません(/lazy の最初の JS に入れないため)。
import { useCallback, useMemo } from 'react';
import { useIsomorphicLayoutEffect } from '../hooks/useController';
import { cx } from '@ishibashi0112/spreadsheet-grid-core/internal/logic/cx';
import type { DEFAULT_ROW_DRAG_LOCALE_TEXT } from '@ishibashi0112/spreadsheet-grid-core/internal/logic/localeTextOptionalFeatures';
import type { FeatureLocaleText } from '@ishibashi0112/spreadsheet-grid-core/internal/logic/localeText';
import type {
  createRowDropCheck,
  getDragRowToken,
  locateDragRowToken,
  resolveRowDragLabel,
} from '@ishibashi0112/spreadsheet-grid-core/internal/logic/rowDragTarget';
import type { RowStepMoves } from '@ishibashi0112/spreadsheet-grid-core/internal/controllers/rowStepMoves';
import { useRowDragController, type CreateRowDragController } from '../hooks/useRowDragController';
import type { GridShellFeatures, RowDragFeatureArgs, RowDragFeatureResult } from './types';

type RowDragTexts = FeatureLocaleText<typeof DEFAULT_ROW_DRAG_LOCALE_TEXT>;

// 機能の中身(features/rowDrag.tsx の rowDragImpl)。
export type RowDragImpl = {
  createRowDragController: CreateRowDragController;
  createRowDropCheck: typeof createRowDropCheck;
  getDragRowToken: typeof getDragRowToken;
  locateDragRowToken: typeof locateDragRowToken;
  resolveRowDragLabel: typeof resolveRowDragLabel;
  rowStepMoves: RowStepMoves;
};

export const useRowDragHost = <T extends object,>(
  {
    rowModel,
    visibleColumns,
    isRowDraggable,
    canDropRow,
    rows,
    resolveRowKey,
    hasRowKeys,
    localeTexts,
    blockedByRemovedRows = false,
    rowOffset = 0,
    ...controllerArgs
  }: RowDragFeatureArgs<T>,
  impl: RowDragImpl | undefined,
): RowDragFeatureResult<T> => {
  // 変更(1.3.0 / Solid 版の品質の段 2-9): 落とせるかの判定 / ゴーストのラベル / 掴んだ行の控えと探し直しは core の
  //   logic/rowDragTarget(Solid 版と同じ処理)。ここはメモ化だけを持ちます(コントローラは関数が変わると答えの控えを捨てる /
  //   引いている間の行を探し直すので、変わる回数は前と同じ)。
  // 変更(後から読む入口 2026-12-17 段 4): 判定とラベルの関数は機能の中身(impl)から。中身が届くまではコントローラが無いので
  //   呼ばれません(代わりの値を渡すだけ)。
  const canDropAt = useMemo(
    () => (impl === undefined ? undefined : impl.createRowDropCheck(canDropRow, rows, resolveRowKey, rowOffset)),
    [impl, canDropRow, rows, resolveRowKey, rowOffset],
  );
  const getRowDragLabel = useCallback(
    (viewIndex: number): string =>
      impl === undefined
        ? ''
        : impl.resolveRowDragLabel(rowModel, visibleColumns, viewIndex, (localeTexts as RowDragTexts).dragRowLabel),
    [impl, rowModel, visibleColumns, localeTexts],
  );
  const getDragRow = useCallback(
    (viewIndex: number) => (impl === undefined ? undefined : impl.getDragRowToken(rowModel, viewIndex)),
    [impl, rowModel],
  );
  const locateDragRow = useCallback(
    (token: unknown, hint: number): number | null =>
      impl === undefined ? null : impl.locateDragRowToken(rowModel, hasRowKeys, token, hint),
    [impl, rowModel, hasRowKeys],
  );
  const {
    onRowDragHandlePointerDown,
    leftIndicatorRef: leftRowDropIndicatorRef,
    centerIndicatorRef: centerRowDropIndicatorRef,
    rightIndicatorRef: rightRowDropIndicatorRef,
    applyReorderSettle: applyRowReorderSettle,
  } = useRowDragController({
    ...controllerArgs,
    getRowDragLabel,
    getDragRow,
    locateDragRow,
    canDropAt,
    // 追加(1.10.0 / 入力行): 入力行の下へは落とせない(落とせる最後のスロット = 入力行の上)。
    maxDropSlot: rowModel.newRow?.index,
  }, impl?.createRowDragController);
  // 行の並び替え確定(rowModel 差し替え)後に settle アニメを発火します。直前のドロップで armed の
  //   ときだけ動き、それ以外(編集 / フィルター等の rowModel 変化)は即 return するため無害です。
  // 変更(React 18 対応 2026-10-28): React 18 の SSR で警告を出さない useIsomorphicLayoutEffect に(クライアントでは useLayoutEffect のまま)。
  useIsomorphicLayoutEffect(() => {
    applyRowReorderSettle();
  }, [rowModel, applyRowReorderSettle]);

  // 追加(row-drag ③): 行ドラッグハンドル列(合成列)の本体です。掴み手の pointerdown だけで
  //   ドラッグを開始し(セル選択へは伝播させない)、ソート / フィルター中は淡色 + 理由の
  //   ツールチップにします。isRowDraggable が false の行にはハンドルを出しません。
  const rowDragOperable = controllerArgs.enabled;
  const renderHandleCell = useCallback(
    (row: T, rowIndex: number) => {
      if (isRowDraggable) {
        const sourceRowIndex = rowModel.getSourceIndex(rowIndex) ?? rowIndex;
        const rowKey = rowModel.getRowKey(rowIndex) ?? rowIndex;
        if (!isRowDraggable(row, { rowKey, sourceRowIndex })) {
          return null;
        }
      }
      return (
        <span
          className={cx(
            'ssg-row-drag-handle',
            !rowDragOperable && 'ssg-row-drag-handle--disabled',
          )}
          data-ssg-tooltip={
            rowDragOperable
              ? (localeTexts as RowDragTexts).dragRow
              : blockedByRemovedRows
                ? (localeTexts as RowDragTexts).dragRowDisabledRemoved
                : (localeTexts as RowDragTexts).dragRowDisabled
          }
          aria-hidden="true"
          onPointerDown={
            rowDragOperable
              ? (event) => onRowDragHandlePointerDown(rowIndex, event)
              : undefined
          }
        >
          <svg
            width="8"
            height="14"
            viewBox="0 0 8 14"
            fill="currentColor"
            aria-hidden="true"
            focusable="false"
          >
            <circle cx="2" cy="3" r="1" />
            <circle cx="6" cy="3" r="1" />
            <circle cx="2" cy="7" r="1" />
            <circle cx="6" cy="7" r="1" />
            <circle cx="2" cy="11" r="1" />
            <circle cx="6" cy="11" r="1" />
          </svg>
        </span>
      );
    },
    [isRowDraggable, rowModel, rowDragOperable, blockedByRemovedRows, onRowDragHandlePointerDown, localeTexts],
  );

  // 追加(2.12.0 / アクセシビリティ): 引かずに行を 1 つ動かす操作(右クリックのメニューと Alt+Shift+↑ / ↓)。動かせる条件と確定は
  //   ドラッグと同じ(コントローラへ渡しているものと同じ値)。
  const rowStepMoves = impl?.rowStepMoves;
  const rowStepInput = {
    operable: rowDragOperable,
    blockedByRemovedRows,
    rowModel,
    visibleColumns,
    isRowDraggable,
    canDropAt,
    commitRowMove: controllerArgs.commitRowMove,
    gridRootRef: controllerArgs.gridRootRef,
    localeTexts,
  };

  return {
    canMoveRow: (viewIndex, direction) =>
      rowStepMoves !== undefined && rowStepMoves.resolve(rowStepInput, viewIndex, direction) !== null,
    moveRow: (viewIndex, direction) => rowStepMoves?.run(rowStepInput, viewIndex, direction),
    renderHandleCell,
    // 行ドロップ位置のガイド線(各ペイン分)。class はペインごとにシェルが決めます(左端のペインはキャップ付き)。
    renderDropIndicator: (pane, className) => (
      <div
        ref={
          pane === 'left'
            ? leftRowDropIndicatorRef
            : pane === 'center'
              ? centerRowDropIndicatorRef
              : rightRowDropIndicatorRef
        }
        className={className}
      />
    ),
  };
};

// 入口 /lazy の最初の部品(中身なし)。enableRowDrag の表になったら features/rowDrag の部品へ差し替えます。
export const rowDragHostFeature: GridShellFeatures['rowDrag'] = {
  useRowDrag: <T extends object,>(args: RowDragFeatureArgs<T>) => useRowDragHost(args, undefined),
};