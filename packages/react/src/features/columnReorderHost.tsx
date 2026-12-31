// 分離(/lazy の初回を軽くする 2026-12-28): 列の並べ替えの hook の本体です。全部入りと /lite は中身(列ヘッダーのドラッグの
//   コントローラ)を最初から渡し、/lazy は中身が届くまで何もしない部品(lazyIdleParts)で同じ hook を呼びます(掴み手の場所だけを出し、
//   押しても何も起きない。届いたときに見出しがずれないようにするため)。
import type { ColumnStepMoves } from '@ishibashi0112/spreadsheet-grid-core/internal/controllers/columnStepMoves';
import { useIsomorphicLayoutEffect } from '../hooks/useController';
import {
  useColumnHeaderDragController,
  type CreateColumnHeaderDragController,
} from '../hooks/useColumnHeaderDragController';
import type { ColumnReorderFeatureArgs, ColumnReorderFeatureResult } from './types';

export const useColumnReorderHost = <T extends object,>(
  args: ColumnReorderFeatureArgs<T>,
  create: CreateColumnHeaderDragController,
  // 追加(2.12.0 / アクセシビリティ): 引かずに動かす操作の部品(/lazy は中身が届くまで無し = 項目を出さず、キーも受けない)。
  stepMoves?: ColumnStepMoves,
): ColumnReorderFeatureResult<T> => {
  // 追加(13-B3-2): ヘッダー D&D 並べ替え controller(ドロップインジケータ ref + 安定ハンドラ)。
  //   enabled は controlled columns(onColumnsChange あり)のときだけ true。
  const {
    onColumnDragHandlePointerDown,
    leftIndicatorRef,
    centerIndicatorRef,
    rightIndicatorRef,
    // 追加(案A): 並べ替え確定後に呼ぶ settle アニメ発火関数です。
    applyReorderSettle,
    // 追加(1.6.0 / 列見出しの多段化): 列のグループの見出しの掴み手。
    onColumnGroupDragHandlePointerDown,
    moveColumnStep,
  } = useColumnHeaderDragController<T>(args, create);

  // 追加(案A): 列レイアウト確定(並べ替え commit を含む)後に settle アニメを発火します。
  //   applyReorderSettle は「直前のドラッグが same-pane 並べ替えで armed のとき」だけ動き、
  //   それ以外(初回 / リサイズ / ピン / 非表示)は即 return するため本 effect が走っても無害です。
  //   useLayoutEffect は paint 前に走るため、瞬間移動は見えず最初から「元位置→新位置」へ滑ります。
  const { paneLayout } = args;
  // 変更(React 18 対応 2026-10-28): React 18 の SSR で警告を出さない useIsomorphicLayoutEffect に(クライアントでは useLayoutEffect のまま)。
  useIsomorphicLayoutEffect(() => {
    applyReorderSettle();
  }, [paneLayout, applyReorderSettle]);

  return {
    onColumnDragHandlePointerDown,
    onColumnGroupDragHandlePointerDown,
    listColumnMoves: stepMoves && args.enabled ? (columnKey) => stepMoves.list(args, columnKey) : undefined,
    moveColumn:
      stepMoves && args.enabled
        ? (columnKey, direction, groupKey) => stepMoves.run(moveColumnStep, args, columnKey, direction, groupKey)
        : undefined,
    // ドロップインジケータ(縦線)。controller が ref 経由で display/left を imperative に制御します
    //   (ドラッグ中の再レンダーなし → GridHeaderRow の memo を維持)。
    renderDropIndicator: (pane, style) => (
      <div
        ref={pane === 'left' ? leftIndicatorRef : pane === 'center' ? centerIndicatorRef : rightIndicatorRef}
        className="ssg-col-drop-indicator"
        style={style}
      />
    ),
  };
};