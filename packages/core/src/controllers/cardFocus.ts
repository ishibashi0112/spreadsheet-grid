import { getActiveElement } from '../utils/shadowDom';
import type { ReadonlyElementRef } from './popoverSupport';

// 追加(2.10.0 / カード表示): 1 件の編集画面を閉じた後に、グリッドへフォーカスを戻します。画面が外れてフォーカスがどこにも無いか、まだ
//   画面の中にあるときだけです(アプリが閉じると同時に自分の入力欄やダイアログへ移したフォーカスは奪わない)。
export const restoreGridFocusAfterCard = (gridRootRef: ReadonlyElementRef): void => {
  requestAnimationFrame(() => {
    const root = gridRootRef.current;
    if (root === null) {
      return;
    }
    const active = getActiveElement(root);
    const { body, documentElement } = root.ownerDocument;
    if (active === null || active === body || active === documentElement || active.closest('.ssg-card-form') !== null) {
      root.focus({ preventScroll: true });
    }
  });
};