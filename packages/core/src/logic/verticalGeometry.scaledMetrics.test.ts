// 追加(1.20.0 / 行ごとの高さ): 累積和の窓出し(computeAutoHeightVerticalGeometry)の縮めて写す経路のテストです。
//   - maxBodyPx を渡さない / 論理全高が上限以内なら 1.19.0 と同じ(sf=1 / translateY=0 / 基準 0)。
//   - 一様な高さの累積和を縮めると、一様な経路(computeVerticalGeometry)と率・物理の全高・translateY・基準・行の start が同じ。
//   - 行ごとに高さが違う 100 万行(論理全高が上限の何倍も)で、どのスクロールの位置でも
//     画面の位置 = 見出し + rowTop(i) - 論理の位置、可視域を窓が覆う、transform が float32 の正確な整数の範囲、末尾の行が下端に届く。
import { describe, it, expect } from 'vitest';
import {
  WINDOW_BASE_CHUNK_PX,
  computeAutoHeightVerticalGeometry,
  computeVerticalGeometry,
  createUniformRowMetrics,
  resolveVerticalScale,
  type RowMetrics,
} from './verticalGeometry';
import { createPrefixRowMetrics } from './rowHeightStore';

const FLOAT32_EXACT = 2 ** 24;

const prefixMetrics = (heights: ArrayLike<number>): RowMetrics => {
  const prefix = new Float64Array(heights.length + 1);
  for (let i = 0; i < heights.length; i += 1) {
    prefix[i + 1] = prefix[i] + heights[i];
  }
  return createPrefixRowMetrics(prefix, heights.length);
};

// 決まった並びの擬似乱数(テストを毎回同じにする)。
const seeded = (seed: number) => {
  let x = seed >>> 0;
  return () => {
    x = (x * 1664525 + 1013904223) >>> 0;
    return x / 2 ** 32;
  };
};

describe('computeAutoHeightVerticalGeometry: 縮めない表は 1.19.0 と同じ', () => {
  it('maxBodyPx を渡さない・論理全高が上限以内なら sf=1 / translateY=0 / 基準 0 / start = 見出し + rowTop', () => {
    const metrics = prefixMetrics(Array.from({ length: 500 }, (_, i) => 20 + (i % 7) * 10));
    for (const maxBodyPx of [undefined, 15_000_000, metrics.totalBodyHeight]) {
      for (const scrollTop of [0, 1234, 99_999]) {
        const g = computeAutoHeightVerticalGeometry(
          { headerHeight: 36, viewportHeight: 400, scrollTop, overscan: 20, maxBodyPx },
          metrics,
        );
        expect(g.scaleFactor).toBe(1);
        expect(g.translateY).toBe(0);
        expect(g.windowBaseOffsetPx).toBe(0);
        expect(g.physicalBodyHeight).toBe(metrics.totalBodyHeight);
        for (const row of g.rows) {
          expect(row.start).toBe(36 + metrics.rowTop(row.index));
        }
      }
    }
  });
});

describe('computeAutoHeightVerticalGeometry: 一様な高さの累積和は一様な経路と同じに縮める', () => {
  const rowCount = 1_000_000;
  const rowHeight = 36;
  const maxBodyPx = 15_000_000;
  const headerHeight = 40;
  const viewportHeight = 600;
  const metrics = createUniformRowMetrics(rowCount, rowHeight);
  const { physicalMax } = resolveVerticalScale(headerHeight, rowCount * rowHeight, viewportHeight, maxBodyPx);
  const positions = [0, 1, 777, 4_000_000, 7_654_321, physicalMax - 1, physicalMax, physicalMax + 500];

  it.each(positions)('scrollTop %d', (scrollTop) => {
    const uniform = computeVerticalGeometry({
      rowCount,
      rowHeight,
      headerHeight,
      viewportHeight,
      scrollTop,
      overscan: 20,
      maxBodyPx,
    });
    const scaled = computeAutoHeightVerticalGeometry(
      { headerHeight, viewportHeight, scrollTop, overscan: 20, maxBodyPx },
      metrics,
    );
    expect(scaled.scaleFactor).toBe(uniform.scaleFactor);
    expect(scaled.scaleFactor).toBeGreaterThan(1);
    expect(scaled.physicalBodyHeight).toBe(uniform.physicalBodyHeight);
    expect(scaled.logicalBodyHeight).toBe(uniform.logicalBodyHeight);
    expect(scaled.translateY).toBe(uniform.translateY);
    expect(scaled.windowBaseOffsetPx).toBe(uniform.windowBaseOffsetPx);
    expect(scaled.rows[0].index).toBe(uniform.rows[0].index);
    const uniformStart = new Map(uniform.rows.map((row) => [row.index, row.start]));
    let common = 0;
    for (const row of scaled.rows) {
      const start = uniformStart.get(row.index);
      if (start !== undefined) {
        expect(row.start).toBe(start);
        common += 1;
      }
    }
    expect(common).toBeGreaterThan(30);
  });
});

describe('computeAutoHeightVerticalGeometry: 行ごとに高さが違う 100 万行を縮めて写す', () => {
  const rowCount = 1_000_000;
  const random = seeded(20261213);
  const heights = new Float64Array(rowCount);
  for (let i = 0; i < rowCount; i += 1) {
    // 20〜220px(背の高い行が混ざる)。ときどき 600px の行。
    heights[i] = random() < 0.01 ? 600 : 20 + Math.floor(random() * 200);
  }
  const metrics = prefixMetrics(heights);
  const headerHeight = 36;
  const viewportHeight = 700;

  it.each([15_000_000, 8_000_000])('上限 %d px', (maxBodyPx) => {
    expect(metrics.totalBodyHeight).toBeGreaterThan(maxBodyPx * 5);
    const { physicalMax, scaleFactor } = resolveVerticalScale(
      headerHeight,
      metrics.totalBodyHeight,
      viewportHeight,
      maxBodyPx,
    );
    const logicalMax = headerHeight + metrics.totalBodyHeight - viewportHeight;
    const samples = [0, 1, 2, 1_000, physicalMax / 3, physicalMax / 2, physicalMax - 10, physicalMax - 1, physicalMax];
    for (let k = 0; k < 40; k += 1) {
      samples.push(Math.floor(random() * physicalMax));
    }
    for (const scrollTop of samples) {
      const g = computeAutoHeightVerticalGeometry(
        { headerHeight, viewportHeight, scrollTop, overscan: 20, maxBodyPx },
        metrics,
      );
      expect(g.scaleFactor).toBe(scaleFactor);
      expect(g.physicalBodyHeight).toBe(maxBodyPx);
      const logicalTop = Math.min(Math.max(scrollTop, 0), physicalMax) * scaleFactor;
      expect(logicalTop).toBeLessThanOrEqual(logicalMax + 1e-6);
      // 基準は窓の先頭の行の論理 top を切り下げた値。
      expect(g.windowBaseOffsetPx % WINDOW_BASE_CHUNK_PX).toBe(0);
      expect(g.windowBaseOffsetPx).toBeLessThanOrEqual(metrics.rowTop(g.rows[0].index));
      // transform は float32 の正確な整数の範囲(行の start も wrapper の translateY も)。
      expect(Math.abs(g.translateY)).toBeLessThan(FLOAT32_EXACT);
      expect(g.translateY).toBeLessThanOrEqual(g.physicalBodyHeight + 1);
      for (const row of g.rows) {
        expect(Math.abs(row.start)).toBeLessThan(FLOAT32_EXACT);
        expect(row.size).toBe(heights[row.index]);
        // 画面の位置(スクロールコンテナの中の見た目の y)= 見出し + 論理 top - 論理の位置。
        const screenY = row.start + g.translateY - Math.min(Math.max(scrollTop, 0), physicalMax);
        expect(screenY).toBeCloseTo(headerHeight + metrics.rowTop(row.index) - logicalTop, 3);
      }
      // 窓は可視域 [論理の位置, 論理の位置 + 可視の高さ] を覆う。
      const first = g.rows[0];
      const last = g.rows[g.rows.length - 1];
      expect(metrics.rowTop(first.index)).toBeLessThanOrEqual(logicalTop);
      expect(
        last.index === rowCount - 1 || metrics.rowTop(last.index) + heights[last.index] >= logicalTop + viewportHeight,
      ).toBe(true);
      // 窓の行は連続して隙間が無い。
      for (let r = 1; r < g.rows.length; r += 1) {
        expect(g.rows[r].index).toBe(g.rows[r - 1].index + 1);
        expect(g.rows[r].start).toBe(g.rows[r - 1].start + (g.rows[r - 1].size ?? 0));
      }
    }
    // 末尾: 物理の可動域の端で、最後の行の下端が可視域の下端にそろう。
    const bottom = computeAutoHeightVerticalGeometry(
      { headerHeight, viewportHeight, scrollTop: physicalMax, overscan: 20, maxBodyPx },
      metrics,
    );
    const lastRow = bottom.rows[bottom.rows.length - 1];
    expect(lastRow.index).toBe(rowCount - 1);
    const lastBottom = lastRow.start + bottom.translateY - physicalMax + heights[rowCount - 1];
    expect(lastBottom).toBeCloseTo(viewportHeight, 3);
    // 先頭: 0 で最初の行が見出しの下。
    const top = computeAutoHeightVerticalGeometry(
      { headerHeight, viewportHeight, scrollTop: 0, overscan: 20, maxBodyPx },
      metrics,
    );
    expect(top.rows[0]).toMatchObject({ index: 0, start: headerHeight });
    expect(top.translateY).toBe(0);
  });

  it('展開行の帯(detailSize)も縮めた窓に載る', async () => {
    const { createDetailRowMetrics } = await import('./verticalGeometry');
    const withDetails = createDetailRowMetrics(metrics, [
      { index: 900_000, height: 400 },
      { index: 900_001, height: 300 },
    ]);
    const anchorTop = withDetails.rowTop(900_000);
    const { scaleFactor } = resolveVerticalScale(36, withDetails.totalBodyHeight, 700, 15_000_000);
    const g = computeAutoHeightVerticalGeometry(
      { headerHeight: 36, viewportHeight: 700, scrollTop: anchorTop / scaleFactor, overscan: 20, maxBodyPx: 15_000_000 },
      withDetails,
    );
    const master = g.rows.find((row) => row.index === 900_000);
    expect(master?.detailSize).toBe(400);
    expect(master?.size).toBe(heights[900_000]);
    const next = g.rows.find((row) => row.index === 900_001);
    expect(next?.start).toBe((master?.start ?? 0) + heights[900_000] + 400);
  });
});