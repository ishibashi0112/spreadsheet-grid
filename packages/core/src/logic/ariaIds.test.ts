import { describe, expect, it } from 'vitest';
import {
  createGridAriaRowStitch,
  resolveGridCellDomId,
  resolveGridPaneOwns,
  resolvePaneRowOwns,
} from './ariaIds';

describe('ariaIds(ペインに分かれた行を 1 つの行として読ませる id)', () => {
  it('中央のペインの行が、行番号の列・左固定・中央・右固定の順にセルを持つ', () => {
    // 左固定 2 列・中央 3 列・右固定 1 列(中央のうち描いているのは 2 列)。
    const stitch = createGridAriaRowStitch('g', 2, 1, 6);
    expect(resolvePaneRowOwns(stitch, 'center', 5, [{ logicalIndex: 2 }, undefined, { logicalIndex: 4 }])).toBe(
      'g-r5c1 g-r5c2 g-r5c3 g-r5c4 g-r5c6 g-r5c7',
    );
  });

  it('固定した列が無ければ、行番号の列と自分のセルだけを持つ', () => {
    const stitch = createGridAriaRowStitch('g', 0, 0, 3);
    expect(resolvePaneRowOwns(stitch, 'center', 2, [{ logicalIndex: 0 }])).toBe('g-r2c1 g-r2c2');
  });

  it('左右のペインの行は持たない', () => {
    const stitch = createGridAriaRowStitch('g', 1, 1, 3);
    expect(resolvePaneRowOwns(stitch, 'left', 2, [{ logicalIndex: 0 }])).toBeUndefined();
    expect(resolvePaneRowOwns(stitch, 'right', 2, [{ logicalIndex: 2 }])).toBeUndefined();
  });

  it('セルとペインの id は表の id から決まる', () => {
    expect(resolveGridCellDomId('g', 3, 4)).toBe('g-r3c4');
    expect(resolveGridPaneOwns('g')).toBe('g-center g-left g-right');
  });
});