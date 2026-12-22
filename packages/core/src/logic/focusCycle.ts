// 追加(1.0.1 / 2026-11-09 実アプリの総点検 AP-32): ポップオーバーの中で Tab を回すための、次にフォーカスする要素です。
//   列フィルターのポップオーバーは body 直下にあり、最後のボタンの次の Tab でページの先頭へ出て、開いたまま残っていました
//   (外へ出た後は Esc でも閉じない)。最後の要素で Tab なら先頭へ、先頭で Shift+Tab なら最後へ回します。
//   それ以外はブラウザの既定の移動に任せます(null)。

// Tab で止まりうる要素です(tabIndex が負の要素は後で外します)。
const TABBABLE_SELECTOR =
  'a[href], button:not([disabled]), input:not([disabled]):not([type="hidden"]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([disabled]), summary, [contenteditable]:not([contenteditable="false"])';

// Tab で止まるか。contenteditable の要素は tabindex を書かなくても止まりますが、tabIndex は -1 を返すブラウザがあります。
const isTabStop = (element: HTMLElement): boolean =>
  element.tabIndex >= 0 || (element.hasAttribute('contenteditable') && !element.hasAttribute('tabindex'));

// 見えていてフォーカスを受けられるか(display: none / visibility: hidden / 閉じた details の中を除く)。
const isShown = (element: HTMLElement): boolean =>
  element.getClientRects().length > 0 &&
  // checkVisibility の無いブラウザ(Safari 17.3 まで)では矩形だけで見ます。
  (typeof element.checkVisibility !== 'function' ||
    element.checkVisibility({ checkVisibilityCSS: true, visibilityProperty: true }));

// 同じ組(同じ form・同じ name)のラジオは、Tab ではその中の 1 つにだけ止まります。止まるのは、フォーカスのあるもの、
//   無ければ選んであるもの、それも無ければ最初のものです。
const keepOneRadioPerGroup = (elements: HTMLElement[], active: Element | null): HTMLElement[] => {
  const isRadio = (element: Element | null): element is HTMLInputElement =>
    element instanceof HTMLInputElement && element.type === 'radio' && element.name !== '';
  return elements.filter((element) => {
    if (!isRadio(element)) {
      return true;
    }
    const group = elements.filter(
      (other): other is HTMLInputElement => isRadio(other) && other.name === element.name && other.form === element.form,
    );
    return (group.find((other) => other === active) ?? group.find((other) => other.checked) ?? group[0]) === element;
  });
};

export const listTabbable = (container: Element, active: Element | null = null): HTMLElement[] => {
  const all = Array.from(container.querySelectorAll<HTMLElement>(TABBABLE_SELECTOR)).filter(isTabStop);
  // 見えていない要素(display: none の中)は飛ばします。レイアウトの無い環境(jsdom)ではどれも矩形が無いので、
  //   見えている要素が 1 つも無ければ全部を使います。
  const visible = all.filter(isShown);
  return keepOneRadioPerGroup(visible.length > 0 ? visible : all, active);
};

export const resolveFocusWrapTarget = (
  container: Element,
  active: Element | null,
  backwards: boolean,
): HTMLElement | null => {
  if (active === null || !container.contains(active)) {
    return null;
  }
  const items = listTabbable(container, active);
  const first = items[0];
  const last = items[items.length - 1];
  if (first === undefined || last === undefined) {
    return null;
  }
  const index = items.indexOf(active as HTMLElement);
  if (index !== -1) {
    if (!backwards && index === items.length - 1) {
      return first;
    }
    if (backwards && index === 0) {
      return last;
    }
    return null;
  }
  // 一覧に無い要素(tabindex="-1" のボタン等)にフォーカスがあるとき: 文書の順で先 / 前に止まる要素が無ければ回します。
  const position = (element: HTMLElement) => active.compareDocumentPosition(element);
  if (!backwards) {
    return items.some((element) => (position(element) & Node.DOCUMENT_POSITION_FOLLOWING) !== 0) ? null : first;
  }
  return items.some((element) => (position(element) & Node.DOCUMENT_POSITION_PRECEDING) !== 0) ? null : last;
};