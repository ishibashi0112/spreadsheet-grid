// 追加(2.10.0 / タッチ操作 touch): スクロール領域の座標 → 画面の座標のテストです。
// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { createScrollPointMapper } from './scrollPointMapper';

const makeScroller = (rect: DOMRect) => {
  const scroller = document.createElement('div');
  Object.defineProperties(scroller, {
    offsetWidth: { value: 300 },
    offsetHeight: { value: 200 },
    clientLeft: { value: 1 },
    clientTop: { value: 2 },
  });
  scroller.getBoundingClientRect = () => rect;
  return scroller;
};

describe('createScrollPointMapper', () => {
  it('枠の線の内側から数える', () => {
    const toClient = createScrollPointMapper(makeScroller(new DOMRect(50, 80, 300, 200)));
    expect(toClient(0, 0)).toEqual({ x: 51, y: 82 });
    expect(toClient(100, 40)).toEqual({ x: 151, y: 122 });
  });

  it('祖先の transform: scale() の中では倍率を掛ける', () => {
    const toClient = createScrollPointMapper(makeScroller(new DOMRect(50, 80, 150, 100)));
    expect(toClient(99, 38)).toEqual({ x: 100, y: 100 });
  });
});