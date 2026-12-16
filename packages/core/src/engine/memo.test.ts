// 追加(本体分解 E-0): createMemo の単体テストです(useMemo と同じ Object.is 比較 / 引数長の違い / NaN)。
import { describe, it, expect, vi } from 'vitest';
import { createMemo, createStableResult, sameFields } from './memo';

describe('createMemo', () => {
  it('引数がすべて Object.is で同一なら compute を呼ばず前回値を返す', () => {
    const compute = vi.fn((a: number[], b: string) => ({ a, b }));
    const memo = createMemo(compute);
    const arr = [1, 2];
    const first = memo(arr, 'x');
    expect(memo(arr, 'x')).toBe(first);
    expect(compute).toHaveBeenCalledTimes(1);

    // 参照が変われば再計算(内容が同じでも useMemo と同じく再計算)。
    const second = memo([1, 2], 'x');
    expect(second).not.toBe(first);
    expect(compute).toHaveBeenCalledTimes(2);
  });

  it('NaN は同一扱い(Object.is)、-0 と +0 は別扱い', () => {
    const compute = vi.fn((n: number) => ({ n }));
    const memo = createMemo(compute);
    const first = memo(NaN);
    expect(memo(NaN)).toBe(first);
    expect(compute).toHaveBeenCalledTimes(1);
    memo(0);
    memo(-0);
    expect(compute).toHaveBeenCalledTimes(3);
  });

  it('インスタンスごとに独立したキャッシュを持つ', () => {
    const compute = vi.fn((n: number) => [n]);
    const a = createMemo(compute);
    const b = createMemo(compute);
    a(1);
    b(1);
    expect(compute).toHaveBeenCalledTimes(2);
    expect(a(1)).not.toBe(b(1));
  });
});

// 追加(2.0.0 / Solid の流儀 段 3): 浅い比べと、出力が浅く同じなら前の出力を返す包み。
describe('sameFields', () => {
  it('ふつうのオブジェクトはキーと値(Object.is)が同じなら同じ', () => {
    const shared = [1];
    expect(sameFields({ a: 1, b: shared }, { a: 1, b: shared })).toBe(true);
    expect(sameFields({ a: 1, b: [1] }, { a: 1, b: [1] })).toBe(false);
    expect(sameFields({ a: 1 }, { a: 1, b: undefined })).toBe(false);
    expect(sameFields({ a: 1, b: undefined }, { a: 1, c: undefined })).toBe(false);
    expect(sameFields({ a: NaN }, { a: NaN })).toBe(true);
  });

  it('配列は長さと各要素が同じなら同じ', () => {
    const item = { k: 1 };
    expect(sameFields([item, 2], [item, 2])).toBe(true);
    expect(sameFields([item], [{ k: 1 }])).toBe(false);
    expect(sameFields([1, 2], [1])).toBe(false);
    expect(sameFields([1], { 0: 1 })).toBe(false);
  });

  it('ふつうでない値(Map・クラス・関数)は同じものだけ同じ', () => {
    expect(sameFields(new Map(), new Map())).toBe(false);
    const fn = () => 1;
    expect(sameFields(fn, fn)).toBe(true);
    expect(sameFields(null, null)).toBe(true);
    expect(sameFields(null, {})).toBe(false);
    class Box {
      v = 1;
    }
    expect(sameFields(new Box(), new Box())).toBe(false);
  });
});

describe('createStableResult', () => {
  it('出力が浅く同じなら前の出力を返し、変わったら新しい出力を返す', () => {
    const shared = { rows: [1, 2] };
    const resolve = createStableResult((n: number) => ({ shared, big: n > 1 }));
    const first = resolve(2);
    expect(resolve(3)).toBe(first);
    const next = resolve(0);
    expect(next).not.toBe(first);
    expect(next.big).toBe(false);
    expect(resolve(-1)).toBe(next);
  });

  it('毎回呼ぶ(引数での省きはしない = 中の memo に任せる)', () => {
    const compute = vi.fn((n: number) => ({ n }));
    const resolve = createStableResult(compute);
    resolve(1);
    resolve(1);
    expect(compute).toHaveBeenCalledTimes(2);
  });
});