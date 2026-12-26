import { describe, it, expect, vi } from 'vitest';

import {
  AUTO_SCROLL_STEP,
  clampClientYAboveFooter,
  clampClientYBelowHeader,
  computeNextScrollPosition,
  createAutoScrollGate,
  resolveAutoScrollAxisDirection,
  resolveScrollContentBox,
  resolveTopAutoScrollStart,
} from './autoScrollGeometry';

describe('resolveScrollContentBox', () => {
  it('ボーダー(clientLeft/Top)とスクロールバー幅を除いたコンテンツ領域を返す', () => {
    // 外形 800x600 / ボーダー各 1px / 縦横スクロールバー 15px の想定:
    //   clientWidth = 800 - 2 - 15 = 783 / clientHeight = 600 - 2 - 15 = 583
    expect(
      resolveScrollContentBox({
        rectLeft: 100,
        rectTop: 50,
        clientLeft: 1,
        clientTop: 1,
        clientWidth: 783,
        clientHeight: 583,
      }),
    ).toEqual({ left: 101, top: 51, right: 884, bottom: 634 });
  });

  it('ボーダー・スクロールバーなしなら外形と一致する', () => {
    expect(
      resolveScrollContentBox({
        rectLeft: 0,
        rectTop: 0,
        clientLeft: 0,
        clientTop: 0,
        clientWidth: 500,
        clientHeight: 400,
      }),
    ).toEqual({ left: 0, top: 0, right: 500, bottom: 400 });
  });
});

describe('resolveAutoScrollAxisDirection', () => {
  // コンテンツ領域 [100, 900] / 端帯 24px を基準にします。
  it('始端帯内(start + threshold 未満)は -1', () => {
    expect(resolveAutoScrollAxisDirection(100, 100, 900, 24)).toBe(-1);
    expect(resolveAutoScrollAxisDirection(123, 100, 900, 24)).toBe(-1);
  });

  it('終端帯内(end - threshold 超)は 1', () => {
    expect(resolveAutoScrollAxisDirection(877, 100, 900, 24)).toBe(1);
    expect(resolveAutoScrollAxisDirection(900, 100, 900, 24)).toBe(1);
  });

  it('帯の外(境界ちょうどを含む)は 0', () => {
    expect(resolveAutoScrollAxisDirection(124, 100, 900, 24)).toBe(0);
    expect(resolveAutoScrollAxisDirection(500, 100, 900, 24)).toBe(0);
    expect(resolveAutoScrollAxisDirection(876, 100, 900, 24)).toBe(0);
  });

  it('回帰(スクロールバー食われ): 外形基準では帯外だった実セル右端付近が、コンテンツ基準では帯内になる', () => {
    // 外形右端 916(縦スクロールバー 15px + ボーダー 1px 込み) / コンテンツ右端 900。
    // ポインタ 880 は旧実装(916 - 24 = 892 より右で発動)では帯外でしたが、
    // 新実装(900 - 24 = 876 より右で発動)では帯内です。
    expect(resolveAutoScrollAxisDirection(880, 100, 900, 24)).toBe(1);
  });
});

describe('computeNextScrollPosition', () => {
  it('direction=0 は現在値を維持する', () => {
    expect(computeNextScrollPosition(120, 0, 18, 1000)).toBe(120);
  });

  it('正方向は step ぶん進み、max で頭打ちになる', () => {
    expect(computeNextScrollPosition(120, 1, 18, 1000)).toBe(138);
    expect(computeNextScrollPosition(990, 1, 18, 1000)).toBe(1000);
    // 端到達後は current === next のため、呼び出し側の scrollTo/選択更新が完全に止まります。
    expect(computeNextScrollPosition(1000, 1, 18, 1000)).toBe(1000);
  });

  it('負方向は step ぶん戻り、0 で頭打ちになる', () => {
    expect(computeNextScrollPosition(120, -1, 18, 1000)).toBe(102);
    expect(computeNextScrollPosition(10, -1, 18, 1000)).toBe(0);
    expect(computeNextScrollPosition(0, -1, 18, 1000)).toBe(0);
  });

  it('max が負(コンテンツがビューポート以下)でも 0 未満へは進まない', () => {
    expect(computeNextScrollPosition(0, 1, 18, -5)).toBe(0);
  });
});

// 追加(合計行 3A): 合計行の上の clientY を本体の見えている最後の位置へ詰める(footerHeight 0 は素通し)。
describe('clampClientYAboveFooter', () => {
  it('footerHeight 0 なら clientY をそのまま返す', () => {
    expect(clampClientYAboveFooter(95, 100, 0)).toBe(95);
    expect(clampClientYAboveFooter(150, 100, 0)).toBe(150);
  });
  it('合計行の上(と下)は合計行の上端の 1px 上へ詰め、それより上はそのまま', () => {
    expect(clampClientYAboveFooter(95, 100, 30)).toBe(69);
    expect(clampClientYAboveFooter(150, 100, 30)).toBe(69);
    expect(clampClientYAboveFooter(50, 100, 30)).toBe(50);
  });
});

describe('clampClientYBelowHeader / resolveTopAutoScrollStart(1.1.0 / 固定行)', () => {
  it('stickyTopHeight 0(上の固定行なし)なら従来どおり', () => {
    expect(clampClientYBelowHeader(10, 50, 0)).toBe(10);
    expect(resolveTopAutoScrollStart(50, 0, 24)).toBe(50);
  });
  it('列見出しと上の固定行の上は本体の行が見え始める位置へ詰め、それより下はそのまま', () => {
    // コンテンツ上端 50 / 列見出し 40 + 固定行 36 = 76 → 本体の行は 126 から見える
    expect(clampClientYBelowHeader(60, 50, 76)).toBe(126);
    expect(clampClientYBelowHeader(110, 50, 76)).toBe(126);
    expect(clampClientYBelowHeader(140, 50, 76)).toBe(140);
  });
  it('上の帯は本体の行が見え始める位置まで(帯の始端 + threshold = その位置)', () => {
    const start = resolveTopAutoScrollStart(50, 76, 24);
    expect(start).toBe(102);
    expect(resolveAutoScrollAxisDirection(125, start, 500, 24)).toBe(-1);
    expect(resolveAutoScrollAxisDirection(126, start, 500, 24)).toBe(0);
    // 固定する高さが帯より狭くても始端はコンテンツ上端より上へ出さない
    expect(resolveTopAutoScrollStart(50, 10, 24)).toBe(50);
  });
});

// 追加(2.10.0): 引いた向きにだけ始める(右端に見えているセルから真下へ引いて、横へも流れて別の列へ書いていた)。
describe('createAutoScrollGate', () => {
  const X = { start: 0, end: 400 };
  const Y = { start: 0, end: 300 };
  const both = { x: X, y: Y };

  it('押しただけ・手ぶれ(6px 未満)では、帯の中でも始めない', () => {
    const gate = createAutoScrollGate({ x: 390, y: 290 });
    expect(gate.resolve({ x: 390, y: 290 }, both)).toEqual({ x: 0, y: 0 });
    expect(gate.resolve({ x: 393, y: 294 }, both)).toEqual({ x: 0, y: 0 });
  });

  it('右の帯の中から真下へ引くと、縦だけが流れる(揺れは見ない)', () => {
    const gate = createAutoScrollGate({ x: 385, y: 100 });
    expect(gate.resolve({ x: 386, y: 150 }, both)).toEqual({ x: 0, y: 0 });
    expect(gate.resolve({ x: 393, y: 200 }, both)).toEqual({ x: 0, y: 0 });
    expect(gate.resolve({ x: 393, y: 290 }, both)).toEqual({ x: 0, y: 1 });
  });

  it('下の帯の中から真横へ引くと、横だけが流れる', () => {
    const gate = createAutoScrollGate({ x: 100, y: 285 });
    expect(gate.resolve({ x: 390, y: 288 }, both)).toEqual({ x: 1, y: 0 });
  });

  it('帯の中から端の向きへ引けば始まる(6px 以上)', () => {
    const gate = createAutoScrollGate({ x: 380, y: 100 });
    expect(gate.resolve({ x: 385, y: 100 }, both)).toEqual({ x: 0, y: 0 });
    expect(gate.resolve({ x: 386, y: 100 }, both)).toEqual({ x: 1, y: 0 });
  });

  it('帯の外から入ったときは、すぐ始まる(これまでと同じ)', () => {
    const gate = createAutoScrollGate({ x: 200, y: 150 });
    expect(gate.resolve({ x: 380, y: 280 }, both)).toEqual({ x: 1, y: 1 });
    const back = createAutoScrollGate({ x: 200, y: 150 });
    expect(back.resolve({ x: 20, y: 20 }, both)).toEqual({ x: -1, y: -1 });
  });

  it('端の行を反対の向きへ引き始めても、逆へは流れない', () => {
    const gate = createAutoScrollGate({ x: 100, y: 290 });
    expect(gate.resolve({ x: 100, y: 280 }, { x: null, y: Y })).toEqual({ x: 0, y: 0 });
    expect(gate.resolve({ x: 100, y: 278 }, { x: null, y: Y })).toEqual({ x: 0, y: 0 });
    // 戻って端の向きへ動けば始まる(いちばん内側にいた所から測る)。
    expect(gate.resolve({ x: 100, y: 285 }, { x: null, y: Y })).toEqual({ x: 0, y: 1 });
  });

  it('もう片方の軸へ長く引いていても、端まで動かせば(それより先が無い)始まる', () => {
    const gate = createAutoScrollGate({ x: 390, y: 20 });
    expect(gate.resolve({ x: 397, y: 260 }, both)).toEqual({ x: 0, y: 0 });
    expect(gate.resolve({ x: 398, y: 260 }, both)).toEqual({ x: 1, y: 0 });
  });

  it('一度始めた向きは、帯を出て戻るとすぐ始まる', () => {
    const gate = createAutoScrollGate({ x: 200, y: 100 });
    expect(gate.resolve({ x: 200, y: 290 }, both)).toEqual({ x: 0, y: 1 });
    expect(gate.resolve({ x: 200, y: 270 }, both)).toEqual({ x: 0, y: 0 });
    expect(gate.resolve({ x: 200, y: 277 }, both)).toEqual({ x: 0, y: 1 });
  });

  it('流さない軸(列の選択・行の選択)は null', () => {
    const gate = createAutoScrollGate({ x: 200, y: 100 });
    expect(gate.resolve({ x: 395, y: 295 }, { x: X, y: null })).toEqual({ x: 1, y: 0 });
    // 流さない軸へ動いた長さは揺れの判定に使わない(列見出しから下へ大きく離れて引いてもよい)。
    const narrow = createAutoScrollGate({ x: 380, y: 0 });
    expect(narrow.resolve({ x: 387, y: 280 }, { x: X, y: null })).toEqual({ x: 1, y: 0 });
  });

  it('指は弧を描くので、横への揺れを 24px まで見ない', () => {
    const mouse = createAutoScrollGate({ x: 378, y: 20 });
    expect(mouse.resolve({ x: 393, y: 200 }, both).x).toBe(1);
    const finger = createAutoScrollGate({ x: 378, y: 20 }, { isTouch: true });
    expect(finger.resolve({ x: 393, y: 200 }, both).x).toBe(0);
  });

  it('マウスの速さは今までどおり、指はゆっくり始めて 1.2 秒で同じ速さになる', () => {
    const now = vi.spyOn(performance, 'now').mockReturnValue(1000);
    try {
      const mouse = createAutoScrollGate({ x: 200, y: 100 });
      mouse.resolve({ x: 200, y: 290 }, both);
      expect(mouse.step()).toBe(AUTO_SCROLL_STEP);
      const finger = createAutoScrollGate({ x: 200, y: 100 }, { isTouch: true });
      finger.resolve({ x: 200, y: 290 }, both);
      expect(finger.step()).toBe(5);
      now.mockReturnValue(1600);
      expect(finger.step()).toBeCloseTo(11.5);
      now.mockReturnValue(9000);
      expect(finger.step()).toBe(AUTO_SCROLL_STEP);
      // 帯から出たら、次はまたゆっくり。
      finger.resolve({ x: 200, y: 200 }, both);
      finger.resolve({ x: 200, y: 290 }, both);
      expect(finger.step()).toBe(5);
    } finally {
      now.mockRestore();
    }
  });
});