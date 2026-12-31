import { useEffect, useState } from 'react';

// 追加(2.12.0 / WCAG 3.3.1): active が delayMs の間続いたら true にします(false に戻るのはすぐ)。
//   入力欄の下に出す「数値で入力してください」などを、打っている途中や、欄から出るボタンの上の押し下げで出さないためです
//   (押し下げた瞬間に文字が出ると、下のボタンがずれて押せなくなる)。
export const useDelayedFlag = (active: boolean, delayMs: number): boolean => {
  const [passed, setPassed] = useState(false);
  useEffect(() => {
    if (!active) {
      return;
    }
    const timerId = window.setTimeout(() => setPassed(true), delayMs);
    return () => {
      window.clearTimeout(timerId);
      setPassed(false);
    };
  }, [active, delayMs]);
  return active && passed;
};