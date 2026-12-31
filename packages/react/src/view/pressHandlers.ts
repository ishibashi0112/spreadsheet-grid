// 追加(2.12.0 / アクセシビリティ): 列フィルターの画面と日付のカレンダーの中のボタンの押し方です。
//   押した瞬間(pointerdown)は、フォーカスを動かさないことだけをします(打ちかけの入力欄がフォーカスを持ったまま)。動くのは
//   離したとき = click。押し間違えてもボタンの外で離せばやめられ(WCAG 2.2 の 2.5.2)、Enter / Space と、読み上げソフトや音声入力の
//   「押す」も同じ click で届きます(前は pointerdown と keydown だけを見ていて、要素の click() では動かなかった)。
import type { MouseEvent, PointerEvent } from 'react';

export const pressHandlers = (onPress: (target: HTMLElement) => void) => ({
  onPointerDown: (event: PointerEvent<HTMLElement>) => {
    event.preventDefault();
    event.stopPropagation();
  },
  onClick: (event: MouseEvent<HTMLElement>) => onPress(event.currentTarget),
});