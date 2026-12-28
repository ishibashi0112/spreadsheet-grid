// 変更(非依存化 ③-18): 本体は controllers/columnHeaderDragController.ts(React 非依存)へ移設し、本 hook は
//   インジケータ用の ref 3 本を用意して useController で最新 args を渡すだけの薄いアダプタです。
//   公開ハンドラ / applyReorderSettle の参照は安定します(GridHeaderRow の memo 維持)。ドラッグ中の
//   unmount はコントローラの dispose が後始末します。
import { useRef, type RefObject } from 'react';
import type {
  ColumnHeaderDragArgs,
  createColumnHeaderDragController,
} from '@ishibashi0112/spreadsheet-grid-core/internal/controllers/columnHeaderDragController';
import { useLateController } from './useController';

export type UseColumnHeaderDragControllerArgs<T extends object> = Omit<
  ColumnHeaderDragArgs<T>,
  | 'leftPaneScrollRef'
  | 'rightPaneScrollRef'
  | 'bodyScrollRef'
  | 'scrollContainerRef'
  | 'leftIndicatorRef'
  | 'centerIndicatorRef'
  | 'rightIndicatorRef'
> & {
  leftPaneScrollRef: RefObject<HTMLDivElement | null>;
  rightPaneScrollRef: RefObject<HTMLDivElement | null>;
  bodyScrollRef: RefObject<HTMLDivElement | null>;
  scrollContainerRef: RefObject<HTMLDivElement | null>;
};

// 変更(/lazy の初回を軽くする 2026-12-28): コントローラを作る関数を引数で受けます(hooks/useColumnMenuController の説明を参照)。
//   届く前の掴み手の押下は何もしません(ドラッグは押した瞬間から追う操作なので、後から始められない)。
export type CreateColumnHeaderDragController = typeof createColumnHeaderDragController;

const noop = () => undefined;

export const useColumnHeaderDragController = <T extends object,>(
  args: UseColumnHeaderDragControllerArgs<T>,
  create: CreateColumnHeaderDragController | undefined,
) => {
  const leftIndicatorRef = useRef<HTMLDivElement | null>(null);
  const centerIndicatorRef = useRef<HTMLDivElement | null>(null);
  const rightIndicatorRef = useRef<HTMLDivElement | null>(null);
  const controller = useLateController(create, (make) => make<T>(), {
    ...args,
    leftIndicatorRef,
    centerIndicatorRef,
    rightIndicatorRef,
  });
  return {
    onColumnDragHandlePointerDown: controller?.onColumnDragHandlePointerDown ?? noop,
    onColumnGroupDragHandlePointerDown: controller?.onColumnGroupDragHandlePointerDown ?? noop,
    leftIndicatorRef,
    centerIndicatorRef,
    rightIndicatorRef,
    applyReorderSettle: controller?.applyReorderSettle ?? noop,
  };
};