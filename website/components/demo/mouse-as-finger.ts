// マウスを指として扱う(タッチ操作のデモを、指で触れない PC でも試せるようにする)。
//   範囲の中で起きたマウスの pointer / mouse / click を捕捉の段で止め、同じ場所へ指(pointerType: 'touch')の PointerEvent と touch 系の
//   イベントを送り直す。動かさずに離したら click も送る(ブラウザがタップの後に送るのと同じ)。スクロールはホイールのまま。
//   デモだけの道具で、ライブラリには入っていない。
const POINTER_ID = 9001;
const TAP_SLOP = 10;

type Point = { x: number; y: number };

export function treatMouseAsFinger(isInside: (target: Element) => boolean): () => void {
  let press: { target: Element; start: Point; last: Point; canceled: boolean } | null = null;
  // 最後に触れた本物のポインタの種類。指で触れた後にブラウザが送る mousedown / click は、指のものなので止めない。
  let lastPointerType = 'mouse';

  const pointer = (type: string, target: Element, at: Point, pressed: boolean) =>
    target.dispatchEvent(
      new PointerEvent(type, {
        bubbles: true,
        cancelable: true,
        composed: true,
        pointerId: POINTER_ID,
        pointerType: 'touch',
        isPrimary: true,
        button: type === 'pointermove' ? -1 : 0,
        buttons: pressed ? 1 : 0,
        clientX: at.x,
        clientY: at.y,
        view: window,
      }),
    );

  // Safari には Touch を作る関数が無いので、ふつうの Event に touches を足して送る。戻り値は preventDefault されたか。
  const touch = (type: string, target: Element, at: Point): boolean => {
    const event = new Event(type, { bubbles: true, cancelable: true, composed: true });
    const point = { identifier: 1, target, clientX: at.x, clientY: at.y };
    const points = type === 'touchend' ? [] : [point];
    Object.defineProperties(event, {
      touches: { value: points },
      targetTouches: { value: points },
      changedTouches: { value: [point] },
    });
    return !target.dispatchEvent(event);
  };

  const takeOver = (event: Event) => {
    event.stopImmediatePropagation();
    if (event.cancelable) {
      event.preventDefault();
    }
  };

  const onPointer = (event: PointerEvent) => {
    if (!event.isTrusted) {
      return;
    }
    lastPointerType = event.pointerType;
    if (event.pointerType !== 'mouse') {
      return;
    }
    const at = { x: event.clientX, y: event.clientY };
    if (event.type === 'pointerdown') {
      if (event.button !== 0 || !(event.target instanceof Element) || !isInside(event.target)) {
        return;
      }
      takeOver(event);
      press = { target: event.target, start: at, last: at, canceled: false };
      pointer('pointerover', press.target, at, true);
      pointer('pointerdown', press.target, at, true);
      press.canceled = touch('touchstart', press.target, at);
      return;
    }
    if (press === null) {
      // 触れていない間のマウスの動きも、表には見せない(見せると「マウスに持ち替えた」とみなして、つまみが消える)。
      if (event.target instanceof Element && isInside(event.target)) {
        event.stopImmediatePropagation();
      }
      return;
    }
    takeOver(event);
    if (event.type === 'pointermove') {
      press.last = at;
      pointer('pointermove', press.target, at, true);
      touch('touchmove', press.target, at);
      return;
    }
    if (event.type !== 'pointerup' && event.type !== 'pointercancel') {
      return;
    }
    const { target, start, last, canceled } = press;
    press = null;
    pointer(event.type, target, last, false);
    const stopped = touch('touchend', target, last) || canceled;
    const isTap = Math.hypot(last.x - start.x, last.y - start.y) < TAP_SLOP;
    if (event.type === 'pointerup' && isTap && !stopped && target.isConnected) {
      target.dispatchEvent(
        new MouseEvent('click', {
          bubbles: true,
          cancelable: true,
          composed: true,
          detail: 1,
          clientX: last.x,
          clientY: last.y,
          view: window,
        }),
      );
    }
  };

  // 本物のマウスの click / dblclick などは、上で送り直しているので止める。
  const onMouse = (event: MouseEvent) => {
    if (lastPointerType !== 'mouse') {
      return;
    }
    if (event.isTrusted && event.button === 0 && event.target instanceof Element && isInside(event.target)) {
      // キーボードで押したボタンの click(detail が 0)は通す。
      if (event.type === 'click' && event.detail === 0) {
        return;
      }
      takeOver(event);
    }
  };

  const pointerTypes = ['pointerdown', 'pointermove', 'pointerup', 'pointercancel', 'pointerover', 'pointerout'] as const;
  const mouseTypes = ['mousedown', 'mouseup', 'mousemove', 'mouseover', 'mouseout', 'click', 'dblclick'] as const;
  pointerTypes.forEach((type) => window.addEventListener(type, onPointer, true));
  mouseTypes.forEach((type) => window.addEventListener(type, onMouse, true));
  return () => {
    pointerTypes.forEach((type) => window.removeEventListener(type, onPointer, true));
    mouseTypes.forEach((type) => window.removeEventListener(type, onMouse, true));
  };
}