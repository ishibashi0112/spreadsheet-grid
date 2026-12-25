// 追加(2.10.0 / タッチ操作 touch): 今の指のタップを、押した先へ届けずに捨てます(タッチのシートを開いている間の外側のタップ = 閉じるだけ)。
//   window の捕捉の pointerdown から呼びます。pointerdown と touchstart を止め、指を離した後にブラウザが作る mousedown / mouseup /
//   click(押したままなら contextmenu)も止めるので、下のチェックボックスやボタン・ダイアログの外側を押したことにはなりません。指を動かしたスクロールは止めません。
const TOUCH_EVENTS = ['touchstart', 'touchend'] as const;
const MOUSE_EVENTS = ['mousedown', 'mouseup', 'click', 'contextmenu'] as const;
// 指を離してから click が来るまで待つ時間(iOS は最大で約 350ms)。
const CLICK_WAIT_MS = 500;

export const swallowTap = (event: PointerEvent): void => {
  event.stopPropagation();
  let timer = 0;
  const stop = () => {
    clearTimeout(timer);
    TOUCH_EVENTS.forEach((type) => window.removeEventListener(type, handleTouchEvent, true));
    MOUSE_EVENTS.forEach((type) => window.removeEventListener(type, handleMouseEvent, true));
    window.removeEventListener('pointerup', handleRelease, true);
    window.removeEventListener('pointercancel', stop, true);
    window.removeEventListener('pointerdown', stop, true);
  };
  // 既定の動き(スクロール)は残します。
  const handleTouchEvent = (next: Event) => next.stopPropagation();
  const handleMouseEvent = (next: Event) => {
    next.stopPropagation();
    next.preventDefault();
    if (next.type === 'click') {
      stop();
    }
  };
  const handleRelease = () => {
    timer = window.setTimeout(stop, CLICK_WAIT_MS);
  };
  TOUCH_EVENTS.forEach((type) => window.addEventListener(type, handleTouchEvent, { capture: true, passive: true }));
  MOUSE_EVENTS.forEach((type) => window.addEventListener(type, handleMouseEvent, true));
  window.addEventListener('pointerup', handleRelease, true);
  window.addEventListener('pointercancel', stop, true);
  // 次に押したら終わりです(配っている途中に足したリスナーは、今の pointerdown では呼ばれない)。
  window.addEventListener('pointerdown', stop, true);
};