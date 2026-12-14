// 追加(1.21.0 / 詳細フィルター・段 6c): 組み立ての画面の中のキーとフォーカスの移し先です(React 版・Solid 版で同じ。どちらも
//   後から読む組み立ての画面だけが読みます)。
//   - 値の欄の Enter で「適用」(IME の変換中は除く。AF5-04 ほか)。
//   - 「+ 条件」「+ まとまり」の後は足した行へ、× の後は隣の行へ(AF1-06 ほか / AF2-04)。
//   - 下書きが捨てられてフォーカスのあった欄が消えたら最初の操作へ(body へ落とさない。AF5-06)。
//   条件とまとまりの要素には data-ssg-advanced-filter-id(下書きの行の id)を付けます(内部の印。公開しない)。
import { isImeComposingKeyEvent } from '../logic/domGuards';

const INPUT_SELECTOR = '.ssg-advanced-filter-input';
const FIRST_CONTROL_SELECTOR = '.ssg-advanced-filter-join-select, .ssg-advanced-filter-add-button, .ssg-advanced-filter-title';
const ROOT_ADD_SELECTOR = '.ssg-advanced-filter-add:not(.ssg-advanced-filter-add--group) .ssg-advanced-filter-add-button';

// 値の欄の Enter(IME の変換中・修飾キーつきは除く)なら、その欄。
export const readAdvancedFilterSubmitInput = (event: KeyboardEvent): HTMLInputElement | null => {
  if (event.key !== 'Enter' || isImeComposingKeyEvent(event) || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) {
    return null;
  }
  const target = event.target;
  return target instanceof HTMLInputElement && target.matches(INPUT_SELECTOR) ? target : null;
};

// 何番目の値の欄か(適用の後に同じ位置の欄へ戻すため。適用すると行を作り直す)。
export const indexOfAdvancedFilterInput = (root: HTMLElement | null | undefined, input: HTMLInputElement): number =>
  root ? Array.prototype.indexOf.call(root.querySelectorAll(INPUT_SELECTOR), input) : -1;

// 最初の操作(つなぎ方の選択・「+ 条件」・見出し)。
export const focusAdvancedFilterFirstControl = (root: HTMLElement | null | undefined): void => {
  root?.querySelector<HTMLElement>(FIRST_CONTROL_SELECTOR)?.focus();
};

// index 番目の値の欄へ(無ければ最初の操作へ)。
export const focusAdvancedFilterInputAt = (root: HTMLElement | null | undefined, index: number): void => {
  if (!root?.isConnected) {
    return;
  }
  const input = index >= 0 ? root.querySelectorAll<HTMLElement>(INPUT_SELECTOR)[index] : undefined;
  if (input) {
    input.focus();
    return;
  }
  focusAdvancedFilterFirstControl(root);
};

// 下書きの行(条件かまとまり)の最初の操作へ。id が null か見つからなければ「+ 条件」(無ければ見出し)へ。
export const focusAdvancedFilterItem = (root: HTMLElement | null | undefined, id: string | null): void => {
  if (!root?.isConnected) {
    return;
  }
  let target: HTMLElement | null = null;
  if (id !== null) {
    for (const element of root.querySelectorAll<HTMLElement>('[data-ssg-advanced-filter-id]')) {
      if (element.getAttribute('data-ssg-advanced-filter-id') === id) {
        target = element.querySelector<HTMLElement>('select, input, button');
        break;
      }
    }
  }
  (target ?? root.querySelector<HTMLElement>(ROOT_ADD_SELECTOR) ?? root.querySelector<HTMLElement>('.ssg-advanced-filter-title'))?.focus();
};

// 画面の中でフォーカスのあった要素(last)が消えて、フォーカスがどこにも無い(body)なら最初の操作へ。移したら true。
export const recoverAdvancedFilterFocus = (root: HTMLElement | null | undefined, last: Element | null): boolean => {
  if (!root?.isConnected || last === null || last.isConnected) {
    return false;
  }
  const doc = root.ownerDocument;
  const active = doc.activeElement;
  if (active !== null && active !== doc.body && active.isConnected) {
    return false;
  }
  focusAdvancedFilterFirstControl(root);
  return true;
};
