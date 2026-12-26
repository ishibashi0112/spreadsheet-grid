// 追加(2.10.0 / タッチ操作 touch): つまみの置き場所(純ロジック)のテストです。
import { describe, expect, it } from 'vitest';
import type { GridColumn, GridFillDirection } from '../model/gridTypes.unbound';
import type { GridPaneLayout } from './geometry';
import {
  resolveTouchFillPoint,
  resolveTouchHandleAim,
  resolveTouchHandleLayout,
  resolveTouchHandlePoint,
  resolveTouchHandleRange,
  resolveVisibleRangeRect,
  type TouchGeometry,
} from './touchHandles';
import { createUniformRowMetrics } from './verticalGeometry';

type Row = { id: number };

// 左の固定 1 列(80)・中央 4 列(各 100)・右の固定 1 列(60)。
const makeLayout = (): GridPaneLayout<Row> => {
  const pane = (name: 'left' | 'center' | 'right', first: number, widths: number[]) => {
    let start = 0;
    const entries = widths.map((width, index) => {
      const entry = {
        column: { key: `c${first + index}` } as GridColumn<Row>,
        logicalIndex: first + index,
        paneLocalStart: start,
        paneLocalSize: width,
        paneLocalEnd: start + width,
      };
      start += width;
      return entry;
    });
    return { pane: name, entries, totalWidth: start };
  };
  return { left: pane('left', 0, [80]), center: pane('center', 1, [100, 100, 100, 100]), right: pane('right', 5, [60]) };
};
// 行番号の列 40 は左のペインの先頭。見出し 30・行 20px × 50・合計行 24・見えている所 300 × 200(下端の合計行を除くと 176)。
const geometry: TouchGeometry<Row> = {
  paneLayout: makeLayout(),
  rowMetrics: createUniformRowMetrics(50, 20),
  rowCount: 50,
  windowFirstRow: 0,
  windowLastRow: 20,
  overlayBaseOffset: 0,
  bodyLayerTranslateY: 0,
  headerHeight: 30,
  footerHeight: 24,
  contentHeight: 30 + 1000 + 24,
  leftLeadingWidth: 40,
  centerLeadingWidth: 0,
  rightLeadingWidth: 0,
  leftPaneTotalWidth: 120,
  rightPaneTotalWidth: 60,
  totalScrollWidth: 580,
  viewportWidth: 300,
  viewportHeight: 176,
};
const range = { r0: 1, r1: 3, c0: 1, c1: 2 };
const origin = { left: 0, top: 0 };

describe('resolveTouchHandlePoint', () => {
  it('始まりは左上、終わりは右下、フィルは左下', () => {
    const size = { width: 100, height: 20 };
    expect(resolveTouchHandlePoint(range, 'start', geometry)).toEqual({ pane: 'center', x: 120, y: 50, ...size, isRight: false, isBottom: false });
    expect(resolveTouchHandlePoint(range, 'end', geometry)).toEqual({ pane: 'center', x: 320, y: 110, ...size, isRight: true, isBottom: true });
    expect(resolveTouchHandlePoint(range, 'fill', geometry)).toEqual({ pane: 'center', x: 120, y: 110, ...size, isRight: false, isBottom: true });
  });

  it('固定した列は見えている所の左端から(右の固定は、中身が狭ければ中央のすぐ右)', () => {
    expect(resolveTouchHandlePoint({ ...range, c0: 0 }, 'start', geometry)).toMatchObject({ pane: 'left', x: 40, y: 50, width: 80, height: 20 });
    expect(resolveTouchHandlePoint({ ...range, c1: 5 }, 'end', geometry)).toMatchObject({ pane: 'right', x: 300, y: 110, width: 60, height: 20 });
    expect(resolveTouchHandlePoint({ ...range, c1: 5 }, 'end', { ...geometry, viewportWidth: 900 })).toMatchObject({ x: 580 });
  });

  it('描いていない行と無い行・無い列では出さない', () => {
    expect(resolveTouchHandlePoint({ ...range, r1: 30 }, 'end', geometry)).toBeNull();
    expect(resolveTouchHandlePoint({ ...range, r1: 30 }, 'start', geometry)).not.toBeNull();
    expect(resolveTouchHandlePoint({ ...range, r1: 10 }, 'end', { ...geometry, rowCount: 5 })).toBeNull();
    expect(resolveTouchHandlePoint({ ...range, c1: 9 }, 'end', geometry)).toBeNull();
  });

  it('縮めて写す大きな表では、描画窓の基準からの差で置く', () => {
    const big = { ...geometry, overlayBaseOffset: 40, bodyLayerTranslateY: 15, windowFirstRow: 2 };
    expect(resolveTouchHandlePoint({ ...range, r0: 3 }, 'start', big)).toMatchObject({ y: 30 + 15 - 40 + 60 });
  });
});

describe('resolveTouchFillPoint', () => {
  const at = (direction: GridFillDirection, r0: number, r1: number, c0: number, c1: number) =>
    resolveTouchFillPoint({ direction, range: { startRow: r0, endRow: r1, startCol: c0, endCol: c1 } }, geometry);

  it('フィルのつまみは引いた先の端の角へ(下と左は左下、右は右下、上は左上)', () => {
    expect(at('down', 4, 6, 1, 2)).toMatchObject({ x: 120, y: 170, isRight: false, isBottom: true });
    expect(at('up', 0, 1, 1, 2)).toMatchObject({ x: 120, y: 30, isRight: false, isBottom: false });
    expect(at('right', 2, 3, 3, 3)).toMatchObject({ x: 420, y: 110, isRight: true, isBottom: true });
    expect(at('left', 2, 3, 0, 1)).toMatchObject({ pane: 'left', x: 40, y: 110, isRight: false, isBottom: true });
    // 引いた先の端の行がまだ描かれていない(自動スクロールの途中など)。
    expect(at('down', 4, 40, 1, 2)).toBeNull();
  });

  it('引いた先の角が隠れていれば、見えている端に出す', () => {
    // 上へ引いた角(左上)が見出しの下で、行は 15px 見えている。
    expect(resolveTouchHandleLayout('fill', at('up', 1, 1, 2, 2)!, geometry, { left: 0, top: 25 })).toMatchObject({ shiftY: 5 });
    // 右へ引いた角(右下)が右の固定列の下。
    expect(resolveTouchHandleLayout('fill', at('right', 2, 2, 2, 2)!, geometry, { left: 10, top: 0 })).toMatchObject({ shiftX: 240 - 310 });
  });
});

describe('resolveTouchHandleLayout', () => {
  const unshifted = { shiftX: 0, shiftY: 0 };

  it('ふつうの所では角を真ん中にした箱、丸は角の真上', () => {
    const start = resolveTouchHandlePoint({ ...range, c0: 2 }, 'start', geometry)!;
    expect(resolveTouchHandleLayout('start', start, geometry, origin)).toEqual({ ...unshifted, boxX: -22, boxY: -22, dotX: 0, dotY: 0 });
    const fill = resolveTouchHandlePoint({ ...range, c0: 2 }, 'fill', geometry)!;
    expect(resolveTouchHandleLayout('fill', fill, geometry, origin)).toEqual({ ...unshifted, boxX: -20, boxY: -20, dotX: 0, dotY: 0 });
  });

  it('角のセルが見出し・固定した列・合計行の下に隠れたら出さない', () => {
    const start = resolveTouchHandlePoint(range, 'start', geometry)!;
    expect(resolveTouchHandleLayout('start', start, geometry, { left: 0, top: 40 })).toBeNull();
    expect(resolveTouchHandleLayout('start', start, geometry, { left: 90, top: 0 })).toBeNull();
    // 右端 320 は、右の固定列(240 から)の下。横に流すと見える。
    const end = resolveTouchHandlePoint(range, 'end', geometry)!;
    expect(resolveTouchHandleLayout('end', end, { ...geometry, viewportWidth: 270 }, origin)).toBeNull();
    expect(resolveTouchHandleLayout('end', end, geometry, { left: 100, top: 0 })).toMatchObject(unshifted);
    // 反対の側へすっかり流れた角(右の端が左の固定列の下)。
    expect(resolveTouchHandleLayout('end', end, geometry, { left: 250, top: 0 })).toBeNull();
    const low = resolveTouchHandlePoint({ ...range, r1: 9 }, 'end', geometry)!;
    expect(resolveTouchHandleLayout('end', low, geometry, { left: 100, top: 0 })).toBeNull();
  });

  it('角が隠れていても角のセルが途中まで見えていれば、見えている端に出す', () => {
    // 右の角 320 が右の固定列(240)の下で、セルは 220 から 20px だけ見えている → 出さない。30px 見えたら出す。
    const end = resolveTouchHandlePoint(range, 'end', geometry)!;
    expect(resolveTouchHandleLayout('end', end, geometry, origin)).toBeNull();
    expect(resolveTouchHandleLayout('end', end, geometry, { left: 10, top: 0 })).toEqual({
      boxX: 240 - 22 - 310,
      boxY: -22,
      dotX: 240 - 310,
      dotY: 0,
      shiftX: 240 - 310,
      shiftY: 0,
    });
    // 左の角が左の固定列(120)の下で、セルは 80px 見えている。
    const start = resolveTouchHandlePoint(range, 'start', geometry)!;
    expect(resolveTouchHandleLayout('start', start, geometry, { left: 20, top: 0 })).toMatchObject({ shiftX: 20, dotX: 20 });
    // 上の角が見出し(30)の下で、行(20px)は 15px 見えている。半分より見えなくなったら出さない。
    expect(resolveTouchHandleLayout('start', start, geometry, { left: 0, top: 25 })).toMatchObject({ shiftY: 5, dotY: 5 });
    expect(resolveTouchHandleLayout('start', start, geometry, { left: 0, top: 31 })).toBeNull();
    // 下の角 190 が合計行(176)の下で、行は 6px → 出さない。下へ流して 12px 見えたら出す。
    const low = resolveTouchHandlePoint({ ...range, r1: 7, c1: 1 }, 'end', geometry)!;
    expect(resolveTouchHandleLayout('end', low, geometry, origin)).toBeNull();
    expect(resolveTouchHandleLayout('end', low, geometry, { left: 0, top: 6 })).toMatchObject({ shiftY: -8 });
  });

  it('表の端では箱を 32px は見える所へ入れ、丸は切れないように 9px 内側へ', () => {
    const wide = { ...geometry, leftPaneTotalWidth: 0, leftLeadingWidth: 0, headerHeight: 0 };
    const first = resolveTouchHandlePoint({ r0: 0, r1: 0, c0: 1, c1: 1 }, 'start', wide)!;
    expect(resolveTouchHandleLayout('start', first, wide, origin)).toEqual({ ...unshifted, boxX: -11, boxY: -11, dotX: 9, dotY: 9 });
    const right = resolveTouchHandlePoint({ ...range, c1: 5 }, 'end', geometry)!;
    expect(resolveTouchHandleLayout('end', right, geometry, origin)).toMatchObject({ boxX: -33, dotX: -9 });
  });
});

describe('範囲', () => {
  it('当たり判定の基準は、角のセルの内側(狭いセルでは真ん中)', () => {
    expect(resolveTouchHandleAim('start', { row: 1, col: 1 }, geometry)).toEqual({ x: 16, y: 10 });
    expect(resolveTouchHandleAim('end', { row: 3, col: 2 }, geometry)).toEqual({ x: -16, y: -10 });
    expect(resolveTouchHandleAim('fill', { row: 3, col: 1 }, geometry)).toEqual({ x: 16, y: -10 });
  });

  it('範囲の見えている所。すっかり隠れたら端の幅 / 高さ 0', () => {
    expect(resolveVisibleRangeRect(range, geometry, origin)).toEqual({ left: 120, top: 50, right: 240, bottom: 110 });
    expect(resolveVisibleRangeRect(range, geometry, { left: 0, top: 30 })).toEqual({ left: 120, top: 30, right: 240, bottom: 80 });
    expect(resolveVisibleRangeRect(range, geometry, { left: 0, top: 500 })).toMatchObject({ top: 30, bottom: 30 });
    expect(resolveVisibleRangeRect({ ...range, c0: 0, c1: 5 }, geometry, origin)).toMatchObject({ left: 40, right: 300 });
    expect(resolveVisibleRangeRect({ ...range, c1: 9 }, geometry, origin)).toBeNull();
  });

  it('つまみを出すのはセルの範囲だけ。表の外は詰める', () => {
    const cell = (r0: number, c0: number, r1: number, c1: number) => ({
      type: 'cell' as const,
      range: { start: { row: r0, col: c0 }, end: { row: r1, col: c1 } },
    });
    expect(resolveTouchHandleRange(cell(3, 2, 1, 1), 50, 6)).toEqual(range);
    expect(resolveTouchHandleRange(cell(3, 2, 90, 9), 50, 6)).toEqual({ r0: 3, r1: 49, c0: 2, c1: 5 });
    expect(resolveTouchHandleRange(cell(60, 2, 90, 9), 50, 6)).toBeNull();
    expect(resolveTouchHandleRange(cell(0, 0, 0, 0), 0, 6)).toBeNull();
    expect(resolveTouchHandleRange(null, 50, 6)).toBeNull();
    expect(resolveTouchHandleRange({ type: 'row', startRow: 0, endRow: 1 }, 50, 6)).toBeNull();
  });
});