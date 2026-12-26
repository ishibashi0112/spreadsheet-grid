// 追加(2.10.0 / タッチ操作 touch): 指で触れる端末かの見張りのテストです。
// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createTouchDeviceStore, watchTouchDevice } from './touchDevice';

const press = (pointerType: string) => window.dispatchEvent(new PointerEvent('pointerdown', { pointerType }));

const stubMatchMedia = (matches: boolean) => {
  const query = Object.assign(new EventTarget(), { matches });
  vi.stubGlobal('matchMedia', () => query);
  return query;
};

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('watchTouchDevice', () => {
  it('指の入力がある端末ではすぐに 1 回だけ知らせる', () => {
    stubMatchMedia(true);
    const onAvailable = vi.fn();
    const watch = watchTouchDevice(onAvailable);
    expect(onAvailable).toHaveBeenCalledTimes(1);
    expect(watch.isTouching()).toBe(false);
    press('touch');
    expect(onAvailable).toHaveBeenCalledTimes(1);
    expect(watch.isTouching()).toBe(true);
    press('mouse');
    expect(watch.isTouching()).toBe(false);
    watch.dispose();
  });

  it('(any-pointer: coarse) に出ない端末でも maxTouchPoints があれば知らせる', () => {
    stubMatchMedia(false);
    vi.stubGlobal('navigator', { maxTouchPoints: 5 });
    const onAvailable = vi.fn();
    watchTouchDevice(onAvailable).dispose();
    expect(onAvailable).toHaveBeenCalledTimes(1);
  });

  it('マウスだけの PC では知らせず、指で触ったかタッチの画面をつないだときに知らせる', () => {
    const query = stubMatchMedia(false);
    const byTouch = vi.fn();
    const watch = watchTouchDevice(byTouch);
    press('mouse');
    press('pen');
    expect(byTouch).not.toHaveBeenCalled();
    press('touch');
    expect(byTouch).toHaveBeenCalledTimes(1);
    watch.dispose();

    const byChange = vi.fn();
    const second = watchTouchDevice(byChange);
    query.dispatchEvent(new Event('change'));
    expect(byChange).not.toHaveBeenCalled();
    query.matches = true;
    query.dispatchEvent(new Event('change'));
    expect(byChange).toHaveBeenCalledTimes(1);
    second.dispose();
  });

  it('dispose の後と、matchMedia の無い環境', () => {
    vi.stubGlobal('matchMedia', undefined);
    const onAvailable = vi.fn();
    const watch = watchTouchDevice(onAvailable);
    watch.dispose();
    press('touch');
    expect(onAvailable).not.toHaveBeenCalled();
    expect(watch.isTouching()).toBe(false);
  });
});

describe('createTouchDeviceStore', () => {
  it('購読するまでは見張らず、購読すると知らせる。やめて購読し直しても(StrictMode)続きから', () => {
    stubMatchMedia(false);
    const store = createTouchDeviceStore(() => false);
    press('touch');
    expect([store.isAvailable(), store.isTouching()]).toEqual([false, false]);
    const first = vi.fn();
    const unsubscribe = store.subscribe(first);
    press('touch');
    expect(first).toHaveBeenCalledTimes(1);
    expect([store.isAvailable(), store.isTouching()]).toEqual([true, true]);
    unsubscribe();
    press('mouse');
    expect([store.isAvailable(), store.isTouching()]).toEqual([true, false]);
    const second = vi.fn();
    const stop = store.subscribe(second);
    press('touch');
    expect(second).toHaveBeenCalledTimes(1);
    expect(store.isTouching()).toBe(true);
    stop();
  });

  it('指で触れる端末では、購読した時点で知らせる', () => {
    stubMatchMedia(true);
    const store = createTouchDeviceStore(() => false);
    expect(store.isAvailable()).toBe(false);
    store.subscribe(() => undefined)();
    expect(store.isAvailable()).toBe(true);
  });

  it('見張り始める前に指で触っていたら、最初から指(機能が後から届く /lazy でも、つまみをすぐに出す)', () => {
    stubMatchMedia(false);
    const store = createTouchDeviceStore(() => true);
    const onAvailable = vi.fn();
    const stop = store.subscribe(onAvailable);
    expect(onAvailable).toHaveBeenCalledTimes(1);
    expect([store.isAvailable(), store.isTouching()]).toEqual([true, true]);
    press('mouse');
    expect(store.isTouching()).toBe(false);
    stop();
  });
});