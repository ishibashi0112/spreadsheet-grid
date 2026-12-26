// 入力欄(input / textarea / select)の value を、今の値と違うときだけ書きます(React 版の制御された入力欄の代わり)。Solid の JSX の式で
//   value を結ぶと、同じ要素のほかの属性が変わったときにも書き直され、IME の変換中の文字を消すことがあるため(上部バーの検索欄と
//   同じ)。戻り値は ref に渡す関数です。
import { createEffect, createRenderEffect, createSignal } from 'solid-js';

type InputElement = HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement;

const writeValue = ([target, next]: readonly [InputElement | undefined, string, unknown?]) => {
  if (target && target.value !== next) {
    target.value = next;
  }
};

export function createInputValue<E extends InputElement>(value: () => string): (element: E) => void {
  const [element, setElement] = createSignal<E>();
  createRenderEffect(() => [element(), value()] as const, writeValue, { name: 'inputValue' });
  return (target) => {
    setElement(() => target);
  };
}

// 同じ描き直しで候補(option)や type も替わる欄に使います。候補が入る前に書いた値は選べず、前の type に書いた値は型に合わないと
//   空になるので、描き終えた後の effect で書きます。options は、値はそのままで候補だけが替わったときの合図です(ブラウザは選んでいた
//   候補が消えると先頭を選ぶ)。
export function createSettledInputValue<E extends InputElement>(
  value: () => string,
  options?: () => unknown,
): (element: E) => void {
  const [element, setElement] = createSignal<E>();
  createEffect(() => [element(), value(), options?.()] as const, writeValue, { name: 'settledInputValue' });
  return (target) => {
    setElement(() => target);
  };
}

// チェックボックスを制御された入力欄のように扱います(React 版の checked と同じ)。押されたらブラウザが変えた checked /
//   indeterminate を元に戻してから知らせ、表示は状態から決めた値で書き直します(状態が変わらなければ元のまま)。
export const controlledToggle =
  (indeterminate: () => boolean, action: () => void) =>
  (event: Event & { currentTarget: HTMLInputElement }): void => {
    const target = event.currentTarget;
    target.checked = !target.checked;
    target.indeterminate = indeterminate();
    action();
  };

// チェックボックスの indeterminate(属性ではなくプロパティ)を状態から書きます(React 版は ref のたびに書く)。戻り値は ref に渡す関数。
export function createIndeterminate(value: () => boolean): (element: HTMLInputElement) => void {
  const [element, setElement] = createSignal<HTMLInputElement>();
  createRenderEffect(
    () => [element(), value()] as const,
    ([target, next]) => {
      if (target) {
        target.indeterminate = next;
      }
    },
    { name: 'inputIndeterminate' },
  );
  return (target) => {
    setElement(() => target);
  };
}