// 追加(2.10.0 / カード表示 view="cards"): 1 件の編集画面を右へ払って一覧へ戻す動きです。画面が指に付いてきて、離した所で戻るか元の
//   位置へ返します。右から左の言語の表(dir="rtl")では向きも左右も逆です(画面は左から入り、左へ払うと戻る)。
//   - 画面のどこからでも始められます。左端から払うとブラウザの「前のページへ戻る」が動くので、左端の帯の touchstart は止めて
//     こちらで受け取ります(iPhone の Safari 13.4 以上。Android の端の「戻る」はページから止められない)。
//   - 縦のスクロールと取り合わないように、画面の CSS は touch-action: pan-y にします。
import { getActiveElement } from '../utils/shadowDom';

const EDGE_PX = 20;
const SLOP_PX = 8;
const FLICK_PX_PER_MS = 0.3;
const FLICK_MIN_PX = 24;
const CONTROL_SELECTOR = 'button, input, select, textarea, label, a, [contenteditable]';
const EXCLUDED_SELECTOR = 'input[type="range"], select[multiple], .ssg-card-custom';

export type SwipeBackArgs = {
  enabled: boolean;
  // 保存していない変更があるなど、すぐには戻れないとき false(元の位置へ返して onBlocked を呼ぶ)。
  canLeave: boolean;
  // 払って(または leave で)画面の外へ出終わった。
  onLeave: () => void;
  onBlocked: () => void;
};

type Gesture = { id: number; x: number; y: number; offset: number | null; previousX: number; previousTime: number; velocity: number };

export const createSwipeBackController = () => {
  let args: SwipeBackArgs | null = null;
  let element: HTMLElement | null = null;
  let gesture: Gesture | null = null;
  let leaving = false;
  // 払う向き(1 = 右、-1 = 左)。
  let sign: 1 | -1 = 1;
  let timer: ReturnType<typeof setTimeout> | undefined;

  // 動きの時間は表と同じトークンから(motion="off" と「視差効果を減らす」では 0ms)。
  const slideTo = (transform: string, done?: () => void) => {
    if (!element) return;
    const text = getComputedStyle(element).getPropertyValue('--ssg-motion-base').trim();
    const duration = (Number.parseFloat(text) || 0) * (text.endsWith('ms') ? 1 : 1000);
    element.style.transition = `transform ${duration}ms var(--ssg-motion-ease)`;
    element.style.transform = transform;
    clearTimeout(timer);
    if (duration === 0) done?.();
    else if (done) timer = setTimeout(done, duration);
  };
  const leave = (done?: () => void) => {
    if (leaving) return;
    leaving = true;
    sign = element && getComputedStyle(element).direction === 'rtl' ? -1 : 1;
    slideTo(`translateX(${sign * 100}%)`, () => (done ?? args?.onLeave)?.());
  };
  const clearSlide = () => {
    clearTimeout(timer);
    element?.style.removeProperty('transition');
    element?.style.removeProperty('transform');
  };
  // 返し終わったら transform を外します(残すと、欄の中の position: fixed の部品の基準がこの画面になる)。
  const settle = () => slideTo('translateX(0)', clearSlide);

  const findTouch = (touches: TouchList) => Array.from(touches).find((touch) => touch.identifier === gesture?.id);
  const handleStart = (event: TouchEvent) => {
    if (gesture) {
      // 2 本目の指が触れたら払う動きをやめる(拡大と取り合わない)。
      if (gesture.offset !== null) settle();
      gesture = null;
      return;
    }
    const target = event.target as Element | null;
    if (!args?.enabled || leaving || event.touches.length !== 1 || !target) return;
    // 打っている欄の中の横の動きは、文字のカーソルの移動に使う。
    if (target.closest(EXCLUDED_SELECTOR) || target === getActiveElement(target)) return;
    const touch = event.touches[0];
    sign = element && getComputedStyle(element).direction === 'rtl' ? -1 : 1;
    const view = target.ownerDocument.defaultView;
    const fromEdge = sign === 1 ? touch.clientX : (view?.innerWidth ?? 0) - touch.clientX;
    if (fromEdge < EDGE_PX && event.cancelable && !target.closest(CONTROL_SELECTOR)) event.preventDefault();
    gesture = { id: touch.identifier, x: touch.clientX, y: touch.clientY, offset: null, previousX: touch.clientX, previousTime: event.timeStamp, velocity: 0 };
  };
  const handleMove = (event: TouchEvent) => {
    const touch = gesture && findTouch(event.changedTouches);
    if (!gesture || !touch || !element) return;
    const dx = (touch.clientX - gesture.x) * sign;
    const dy = touch.clientY - gesture.y;
    if (gesture.offset === null) {
      if (Math.hypot(dx, dy) < SLOP_PX) return;
      if (dx < Math.abs(dy) * 1.5) {
        gesture = null;
        return;
      }
      clearTimeout(timer);
      element.style.transition = 'none';
    }
    if (event.cancelable) event.preventDefault();
    gesture.offset = Math.max(0, dx - SLOP_PX);
    const elapsed = event.timeStamp - gesture.previousTime;
    if (elapsed > 0) gesture.velocity = ((touch.clientX - gesture.previousX) * sign) / elapsed;
    gesture.previousX = touch.clientX;
    gesture.previousTime = event.timeStamp;
    element.style.transform = `translateX(${gesture.offset * sign}px)`;
  };
  const handleEnd = (event: TouchEvent) => {
    if (!gesture || !findTouch(event.changedTouches) || !element) return;
    const { offset, velocity, previousTime } = gesture;
    gesture = null;
    if (offset === null) return;
    // 止めてから離したときは払ったことにしない。
    const flicked = velocity > FLICK_PX_PER_MS && event.timeStamp - previousTime < 80 && offset > FLICK_MIN_PX;
    const far = offset > element.offsetWidth * 0.35 && velocity > -FLICK_PX_PER_MS;
    if (event.type === 'touchcancel' || !(flicked || far)) {
      settle();
    } else if (args?.canLeave) {
      leave();
    } else {
      settle();
      args?.onBlocked();
    }
  };

  const detach = () => {
    element?.removeEventListener('touchstart', handleStart);
    element?.removeEventListener('touchmove', handleMove);
    element?.removeEventListener('touchend', handleEnd);
    element?.removeEventListener('touchcancel', handleEnd);
    element = null;
  };
  return {
    update: (next: SwipeBackArgs) => {
      args = next;
    },
    attach: (next: HTMLElement) => {
      detach();
      element = next;
      next.addEventListener('touchstart', handleStart, { passive: false });
      next.addEventListener('touchmove', handleMove, { passive: false });
      next.addEventListener('touchend', handleEnd);
      next.addEventListener('touchcancel', handleEnd);
    },
    // 左上のボタンや Esc で戻るときも、払ったときと同じ向きへ出ていく。
    leave,
    // 出ていく途中で別の行を開いたとき、元の位置へ戻します。
    reset: () => {
      clearSlide();
      leaving = false;
      gesture = null;
    },
    dispose: () => {
      clearTimeout(timer);
      detach();
      gesture = null;
      leaving = false;
    },
  };
};