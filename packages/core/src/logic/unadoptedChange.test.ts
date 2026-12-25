import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { UNADOPTED_CHANGE_MS, createUnadoptedChangeTimer } from './unadoptedChange';

describe('createUnadoptedChangeTimer', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it('1 秒たつと期限切れ。渡し直したら数え直す', () => {
    const timer = createUnadoptedChangeTimer();
    timer.start();
    vi.advanceTimersByTime(UNADOPTED_CHANGE_MS - 1);
    expect(timer.isExpired()).toBe(false);
    timer.start();
    vi.advanceTimersByTime(UNADOPTED_CHANGE_MS - 1);
    expect(timer.isExpired()).toBe(false);
    vi.advanceTimersByTime(1);
    expect(timer.isExpired()).toBe(true);
    timer.start();
    expect(timer.isExpired()).toBe(false);
  });

  it('V1-03: 同期の処理で時計だけが進んでも期限切れにせず、止まっていた分は 1 回だけ数え直す', () => {
    const timer = createUnadoptedChangeTimer();
    timer.start();
    vi.setSystemTime(Date.now() + 5000);
    expect(timer.isExpired()).toBe(false);
    vi.advanceTimersByTime(UNADOPTED_CHANGE_MS);
    expect(timer.isExpired()).toBe(false);
    vi.setSystemTime(Date.now() + 5000);
    vi.advanceTimersByTime(UNADOPTED_CHANGE_MS);
    expect(timer.isExpired()).toBe(true);
  });
});