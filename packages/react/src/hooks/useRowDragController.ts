// 変更(非依存化 ③-19): 本体は controllers/rowDragController.ts(React 非依存)へ移設し、本 hook はガイド線用の
//   ref 3 本を用意して useController で最新 args を渡すだけの薄いアダプタです。公開ハンドラ / applyReorderSettle
//   の参照は安定します(行 memo 維持)。ドラッグ中の unmount はコントローラの dispose が後始末します。
// 変更(後から読む入口 2026-12-17 段 4): コントローラを作る関数は引数で受けます(入口 /lazy では機能のチャンクが届くまで
//   undefined = 何もしない。届いたら作る。useLateController)。このモジュールはコントローラの本体を import しません。
import { useRef, type RefObject } from 'react';
import type { RowDragArgs, RowDragController } from '@ishibashi0112/spreadsheet-grid-core/internal/controllers/rowDragController';
import { useLateController } from './useController';

export type UseRowDragControllerArgs = Omit<
  RowDragArgs,
  'scrollContainerRef' | 'bodyScrollRef' | 'leftIndicatorRef' | 'centerIndicatorRef' | 'rightIndicatorRef'
> & {
  scrollContainerRef: RefObject<HTMLDivElement | null>;
  bodyScrollRef: RefObject<HTMLDivElement | null>;
};

export type CreateRowDragController = () => RowDragController;

const noop = (): void => {};

export const useRowDragController = (args: UseRowDragControllerArgs, create: CreateRowDragController | undefined) => {
  const leftIndicatorRef = useRef<HTMLDivElement | null>(null);
  const centerIndicatorRef = useRef<HTMLDivElement | null>(null);
  const rightIndicatorRef = useRef<HTMLDivElement | null>(null);
  const controller = useLateController(create, (factory) => factory(), {
    ...args,
    leftIndicatorRef,
    centerIndicatorRef,
    rightIndicatorRef,
  });
  return {
    onRowDragHandlePointerDown: controller?.onRowDragHandlePointerDown ?? noop,
    leftIndicatorRef,
    centerIndicatorRef,
    rightIndicatorRef,
    applyReorderSettle: controller?.applyReorderSettle ?? noop,
  };
};

export default useRowDragController;