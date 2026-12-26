// 追加(2.10.0 / タッチ操作 touch): フィルハンドルを引いている間の値の吹き出しの置き場所のテストです。
import { describe, expect, it } from 'vitest';
import { resolveFillTooltipPosition } from './fillTooltip';

describe('resolveFillTooltipPosition', () => {
  it('マウスではポインタの右下(指の無い表では 2.9 までと同じ)', () => {
    expect(resolveFillTooltipPosition({ x: 100, y: 200, isTouch: false }, 390)).toEqual({ left: 114, top: 218, transform: undefined });
    expect(resolveFillTooltipPosition({ x: 380, y: 2, isTouch: false }, 390)).toEqual({ left: 394, top: 20, transform: undefined });
  });

  it('指では指の上へ。画面の左半分では右へ、右半分では左へ伸ばす', () => {
    expect(resolveFillTooltipPosition({ x: 100, y: 200, isTouch: true }, 390)).toEqual({ left: 76, top: 156, transform: 'translateY(-100%)' });
    expect(resolveFillTooltipPosition({ x: 300, y: 200, isTouch: true }, 390)).toEqual({ left: 324, top: 156, transform: 'translate(-100%, -100%)' });
  });

  it('画面の端では切れない', () => {
    expect(resolveFillTooltipPosition({ x: 5, y: 200, isTouch: true }, 390)).toMatchObject({ left: 8 });
    expect(resolveFillTooltipPosition({ x: 385, y: 200, isTouch: true }, 390)).toMatchObject({ left: 382 });
    // 上の端では、吹き出しの下の端を高さの分だけ下げる。
    expect(resolveFillTooltipPosition({ x: 100, y: 10, isTouch: true }, 390)).toMatchObject({ top: 42 });
  });
});