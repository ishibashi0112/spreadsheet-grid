// @vitest-environment jsdom
// 追加(2.10.0 / カード表示 view="cards"): 右へ払って一覧へ戻す動き(controllers/swipeBackController)のテストです。
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createSwipeBackController } from './swipeBackController';

type Point = { x: number; y?: number; id?: number };

const setup = (options: { canLeave?: boolean; rtl?: boolean; motion?: string } = {}) => {
  const element = document.createElement('div');
  element.innerHTML = '<p id="text">文字</p><input id="field" /><button id="button">押す</button><input id="range" type="range" />';
  element.style.direction = options.rtl === true ? 'rtl' : 'ltr';
  element.style.setProperty('--ssg-motion-base', options.motion ?? '0ms');
  Object.defineProperty(element, 'offsetWidth', { value: 400 });
  document.body.append(element);
  const args = { enabled: true, canLeave: options.canLeave ?? true, onLeave: vi.fn(), onBlocked: vi.fn() };
  const controller = createSwipeBackController();
  controller.update(args);
  controller.attach(element);
  let time = 1000;
  const fire = (type: string, points: Point[], elapsed: number, target = '#text', touches = points) => {
    time += elapsed;
    const toTouch = ({ x, y = 100, id = 1 }: Point) => ({ identifier: id, clientX: x, clientY: y });
    const event = Object.assign(new Event(type, { bubbles: true, cancelable: true }), {
      touches: touches.map(toTouch),
      changedTouches: points.map(toTouch),
    });
    Object.defineProperty(event, 'timeStamp', { value: time });
    element.querySelector(target)!.dispatchEvent(event);
    return event;
  };
  // 指で from から to まで、steps 回に分けて ms かけて払います。
  const swipe = (from: Point, to: Point, ms: number, target?: string) => {
    const steps = 5;
    const start = fire('touchstart', [from], 10, target);
    for (let i = 1; i <= steps; i += 1) {
      const y0 = from.y ?? 100;
      fire('touchmove', [{ x: from.x + ((to.x - from.x) * i) / steps, y: y0 + (((to.y ?? 100) - y0) * i) / steps }], ms / steps, target);
    }
    fire('touchend', [to], 1, target, []);
    return start;
  };
  return { element, controller, args, fire, swipe };
};

beforeEach(() => {
  vi.useFakeTimers();
});
afterEach(() => {
  vi.useRealTimers();
  document.body.innerHTML = '';
});

describe('swipeBackController', () => {
  it('画面の 35% より先まで払うと、外へ出て戻る', () => {
    const t = setup();
    t.swipe({ x: 100 }, { x: 300 }, 2000);
    expect(t.args.onLeave).toHaveBeenCalledTimes(1);
    expect(t.element.style.transform).toBe('translateX(100%)');
  });

  it('短くても速く払えば戻る。ゆっくり短くなら元の位置へ', () => {
    const quick = setup();
    quick.swipe({ x: 100 }, { x: 160 }, 60);
    expect(quick.args.onLeave).toHaveBeenCalledTimes(1);
    const slow = setup();
    slow.swipe({ x: 100 }, { x: 160 }, 1000);
    expect(slow.args.onLeave).not.toHaveBeenCalled();
    expect(slow.element.style.transform).toBe('');
  });

  it('縦に動かしたとき・左へ動かしたときは画面を動かさない', () => {
    const t = setup();
    t.swipe({ x: 100, y: 100 }, { x: 160, y: 300 }, 100);
    t.swipe({ x: 300 }, { x: 100 }, 100);
    expect(t.element.style.transform).toBe('');
    expect(t.args.onLeave).not.toHaveBeenCalled();
  });

  it('戻れないときは元の位置へ返して知らせる', () => {
    const t = setup({ canLeave: false, motion: '200ms' });
    t.swipe({ x: 100 }, { x: 300 }, 300);
    expect(t.args.onLeave).not.toHaveBeenCalled();
    expect(t.args.onBlocked).toHaveBeenCalledTimes(1);
    expect(t.element.style.transform).toBe('translateX(0px)');
    // 返し終わったら transform を残さない(中の position: fixed の部品がずれる)。
    vi.advanceTimersByTime(200);
    expect(t.element.style.transform).toBe('');
  });

  it('打っている欄の中・つまみの上からは始めない。打っていない欄の上からは始める', () => {
    const t = setup();
    t.element.querySelector<HTMLElement>('#field')!.focus();
    t.swipe({ x: 100 }, { x: 300 }, 300, '#field');
    t.swipe({ x: 100 }, { x: 300 }, 300, '#range');
    expect(t.args.onLeave).not.toHaveBeenCalled();
    t.element.querySelector<HTMLElement>('#field')!.blur();
    t.swipe({ x: 100 }, { x: 300 }, 300, '#field');
    expect(t.args.onLeave).toHaveBeenCalledTimes(1);
  });

  it('左端から始めたらブラウザの「戻る」を止める(ボタンの上では止めない = 押せる)', () => {
    const t = setup();
    expect(t.swipe({ x: 5 }, { x: 10 }, 100).defaultPrevented).toBe(true);
    expect(t.swipe({ x: 5 }, { x: 10 }, 100, '#button').defaultPrevented).toBe(false);
    expect(t.swipe({ x: 100 }, { x: 105 }, 100).defaultPrevented).toBe(false);
  });

  it('右から左の言語では、左へ払うと戻る', () => {
    const t = setup({ rtl: true });
    t.swipe({ x: 100 }, { x: 300 }, 300);
    expect(t.args.onLeave).not.toHaveBeenCalled();
    t.swipe({ x: 300 }, { x: 100 }, 300);
    expect(t.args.onLeave).toHaveBeenCalledTimes(1);
    expect(t.element.style.transform).toBe('translateX(-100%)');
  });

  it('2 本目の指が触れたらやめる', () => {
    const t = setup();
    t.fire('touchstart', [{ x: 100 }], 10);
    t.fire('touchmove', [{ x: 200 }], 50);
    t.fire('touchstart', [{ x: 200, id: 2 }], 10, '#text', [{ x: 200 }, { x: 200, id: 2 }]);
    t.fire('touchmove', [{ x: 350 }], 50);
    t.fire('touchend', [{ x: 350 }], 10, '#text', []);
    expect(t.args.onLeave).not.toHaveBeenCalled();
    expect(t.element.style.transform).toBe('');
  });

  it('ボタンで戻るときも同じ向きへ出ていき、動きが終わってから 1 回だけ知らせる', () => {
    const t = setup({ motion: '0.2s' });
    const done = vi.fn();
    t.controller.leave(done);
    t.controller.leave(done);
    expect(t.element.style.transform).toBe('translateX(100%)');
    vi.advanceTimersByTime(199);
    expect(done).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);
    expect(done).toHaveBeenCalledTimes(1);
  });

  it('出ていく途中で別の行を開いたら(reset)元の位置へ戻し、知らせない', () => {
    const t = setup({ motion: '200ms' });
    t.swipe({ x: 100 }, { x: 300 }, 300);
    t.controller.reset();
    vi.advanceTimersByTime(500);
    expect(t.args.onLeave).not.toHaveBeenCalled();
    expect(t.element.style.transform).toBe('');
  });

  it('使えない間(小さな画面が開いている)と、外した後は動かない', () => {
    const t = setup();
    t.controller.update({ ...t.args, enabled: false });
    t.swipe({ x: 100 }, { x: 300 }, 300);
    t.controller.update(t.args);
    t.controller.dispose();
    t.swipe({ x: 100 }, { x: 300 }, 300);
    expect(t.args.onLeave).not.toHaveBeenCalled();
  });
});