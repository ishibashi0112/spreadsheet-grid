// 追加(2.3.0 / ポップアップの差し替え口の 1 回目。別視点の見直し R-中1): 列フィルターの日付の欄で、利用側が描いたカレンダー
//   (renderCalendar)の中にあったフォーカスを守ります。描いたボタンは押すとフォーカスを取れる(ctx.focusable が true)ので、
//   日を選ぶ・今日・クリアでパネルが閉じたとき、月の段から日の段へ描き替わってボタンが消えたときに、フォーカスが body へ
//   落ちていた(その後はポップオーバーの Escape・Tab の回り込み・Enter が効かない)。消えたら欄の入力欄へ戻します。
//   内製のカレンダーは押してもフォーカスを動かさないので使いません。React 版と Solid 版で共通(描いた後に afterRender を呼ぶ)。
import { getActiveElement } from './shadowDom';

export type FilterDateFocusKeeper = {
  // パネルの中の要素がフォーカスを得た(focusin)。
  noteFocusIn: () => void;
  // 欄の外を押した(パネルを閉じる)。フォーカスは押した先へ任せる。
  noteOutsidePress: () => void;
  // パネルを開け閉めした・中身を描き替えた後に呼ぶ。root は欄の要素、panel は開いているパネル(閉じていれば null)。
  afterRender: (root: HTMLElement | null, panel: HTMLElement | null) => void;
};

// フォーカスを失ったか(何も無い・body・この欄を含む Shadow root の host = Shadow root の中で消えた)。
const isFocusLost = (root: HTMLElement, active: Element | null): boolean => {
  if (active === null || active === root.ownerDocument.body) {
    return true;
  }
  const rootNode = root.getRootNode();
  return active.shadowRoot != null && active.shadowRoot === rootNode;
};

export function createFilterDateFocusKeeper(): FilterDateFocusKeeper {
  let inPanel = false;
  return {
    noteFocusIn: () => {
      inPanel = true;
    },
    noteOutsidePress: () => {
      inPanel = false;
    },
    afterRender: (root, panel) => {
      if (root === null) {
        inPanel = false;
        return;
      }
      if (inPanel && isFocusLost(root, getActiveElement(root))) {
        root.querySelector<HTMLInputElement>('.ssg-dp-input')?.focus();
      }
      const active = getActiveElement(root);
      inPanel = panel !== null && active !== null && panel.contains(active);
    },
  };
}