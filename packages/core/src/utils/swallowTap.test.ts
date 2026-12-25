// @vitest-environment jsdom
// 追加(2.10.0 / タッチ操作): タップを押した先へ届けずに捨てる utils/swallowTap の検証です。
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { swallowTap } from './swallowTap';

const EVENTS = ['pointerdown', 'touchstart', 'touchend', 'mousedown', 'mouseup', 'click'];

const setup = () => {
  const box = document.createElement('input');
  box.type = 'checkbox';
  document.body.append(box);
  const seen: string[] = [];
  EVENTS.forEach((type) => box.addEventListener(type, () => seen.push(type)));
  const fire = (type: string) => {
    const event = type.startsWith('pointer')
      ? new PointerEvent(type, { bubbles: true, cancelable: true, pointerType: 'touch' })
      : new MouseEvent(type, { bubbles: true, cancelable: true });
    box.dispatchEvent(event);
    return event;
  };
  const tap = () => ['pointerdown', 'touchstart', 'pointerup', 'touchend', 'mousedown', 'mouseup', 'click'].map(fire);
  return { box, seen, fire, tap };
};

const once = () => window.addEventListener('pointerdown', (event) => swallowTap(event), { capture: true, once: true });

beforeEach(() => {
  vi.useFakeTimers();
});
afterEach(() => {
  vi.runAllTimers();
  vi.useRealTimers();
  document.body.replaceChildren();
});

describe('swallowTap', () => {
  it('押した先には何も届かず、チェックボックスも切り替わらない。次のタップはふつうに届く', () => {
    const t = setup();
    once();
    const events = t.tap();
    expect(t.seen).toEqual([]);
    expect(t.box.checked).toBe(false);
    // 指のイベントの既定の動き(スクロール)は止めない。
    expect(events.filter((event) => event.defaultPrevented).map((event) => event.type)).toEqual(['mousedown', 'mouseup', 'click']);
    t.tap();
    expect(t.seen).toEqual(EVENTS);
    expect(t.box.checked).toBe(true);
  });

  it('スクロールになったら(pointercancel)すぐ終わる', () => {
    const t = setup();
    once();
    t.fire('pointerdown');
    t.fire('pointercancel');
    t.fire('click');
    expect(t.seen).toEqual(['click']);
  });

  it('click が来なければ、離してから 500ms で終わる', () => {
    const t = setup();
    once();
    t.fire('pointerdown');
    vi.advanceTimersByTime(5000);
    t.fire('pointerup');
    vi.advanceTimersByTime(499);
    t.fire('mousedown');
    expect(t.seen).toEqual([]);
    vi.advanceTimersByTime(1);
    t.fire('click');
    expect(t.seen).toEqual(['click']);
  });
});