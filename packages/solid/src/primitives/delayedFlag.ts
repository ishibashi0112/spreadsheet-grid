import { createEffect, createSignal } from 'solid-js';

// 追加(2.12.0 / WCAG 3.3.1): active が delayMs の間続いたら true にします(false に戻るのはすぐ)。React 版の useDelayedFlag と同じです。
//   入力欄の下に出す「数値で入力してください」などを、打っている途中や、欄から出るボタンの上の押し下げで出さないためです
//   (押し下げた瞬間に文字が出ると、下のボタンがずれて押せなくなる)。
export const createDelayedFlag = (active: () => boolean, delayMs: number): (() => boolean) => {
  const [passed, setPassed] = createSignal(false);
  createEffect(active, (isActive) => {
    if (!isActive) {
      setPassed(false);
      return;
    }
    const timerId = window.setTimeout(() => setPassed(true), delayMs);
    return () => window.clearTimeout(timerId);
  });
  return () => active() && passed();
};