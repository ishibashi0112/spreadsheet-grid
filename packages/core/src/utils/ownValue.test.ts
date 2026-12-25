import { describe, expect, it } from 'vitest';
import { ownValue } from './ownValue';

describe('ownValue(V2-05)', () => {
  it('表そのものの値だけを返し、Object.prototype の名前には当たらない', () => {
    const widths: Record<string, number> = { a: 1, valueOf: 5 };
    expect(ownValue(widths, 'a')).toBe(1);
    expect(ownValue(widths, 'valueOf')).toBe(5);
    for (const key of ['constructor', 'toString', 'hasOwnProperty', '__proto__']) {
      expect(ownValue(widths, key)).toBeUndefined();
    }
  });
});