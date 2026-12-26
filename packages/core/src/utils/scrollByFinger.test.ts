// 追加(2.10.0 / タッチ操作 touch): 指の動きのぶんのスクロールのテストです。
// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest';
import { scrollByFinger } from './scrollByFinger';

// jsdom はレイアウトをしないので、動ける範囲(0 〜 max)を scrollTop / scrollLeft に付けます。
const limitScroll = (element: Element, max: number, start = 0) => {
  for (const key of ['scrollTop', 'scrollLeft'] as const) {
    let value = start;
    Object.defineProperty(element, key, {
      configurable: true,
      get: () => value,
      set: (next: number) => {
        value = Math.min(Math.max(next, 0), max);
      },
    });
  }
};

const build = (overflow: string, parent: Element | ShadowRoot): HTMLElement => {
  const element = document.createElement('div');
  element.style.overflow = overflow;
  parent.append(element);
  return element;
};

afterEach(() => {
  document.body.innerHTML = '';
});

describe('scrollByFinger', () => {
  it('中身が指に付いてくる向きへ動かす', () => {
    const inner = build('auto', document.body);
    limitScroll(inner, 500, 100);
    scrollByFinger(inner, 10, -30);
    expect([inner.scrollLeft, inner.scrollTop]).toEqual([90, 130]);
  });

  it('動かせない向きは、外側のスクロールする要素へ渡す(overflow: hidden は飛ばす)', () => {
    const outer = build('auto', document.body);
    const hidden = build('hidden', outer);
    const inner = build('auto', hidden);
    limitScroll(outer, 500, 100);
    limitScroll(hidden, 500, 100);
    limitScroll(inner, 500, 0);
    scrollByFinger(inner, -20, 30);
    expect([inner.scrollLeft, inner.scrollTop]).toEqual([20, 0]);
    expect([hidden.scrollLeft, hidden.scrollTop]).toEqual([100, 100]);
    expect([outer.scrollLeft, outer.scrollTop]).toEqual([100, 70]);
  });

  it('Shadow DOM の中の表は、外側の要素へ渡す', () => {
    const outer = build('auto', document.body);
    const host = build('visible', outer);
    const inner = build('auto', host.attachShadow({ mode: 'open' }));
    limitScroll(outer, 500, 100);
    limitScroll(inner, 0);
    scrollByFinger(inner, 0, 30);
    expect(outer.scrollTop).toBe(70);
  });
});