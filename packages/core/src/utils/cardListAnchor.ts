// 追加(2.10.0 / カード表示 view="cards"): カードの一覧には列見出しが無いので、列フィルターの画面は一覧(スクロールする要素)の
//   上端の中央に出します。表のときは null。
export const CARD_LIST_ANCHOR_CLASS = 'ssg-scroll-container';

export const findCardListAnchor = (gridRoot: Element | null | undefined): HTMLElement | null =>
  gridRoot?.closest('.ssg-root')?.classList.contains('ssg-root--cards') === true
    ? gridRoot.querySelector<HTMLElement>(`.${CARD_LIST_ANCHOR_CLASS}`)
    : null;