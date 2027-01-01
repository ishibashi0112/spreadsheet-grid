// 追加(1.5.0 / 速さの案 B): 行の枠の割り当て(primitives/rowSlots)。
import { describe, expect, it } from 'vitest';
import { assignRowSlots, resolveRowDomKey, type RowSlotKind } from './rowSlots';

type Item = { key: string; kind: RowSlotKind };
const items = (...specs: string[]): Item[] =>
  specs.map((spec) => ({
    key: spec.replace(/^[sk]:/, ''),
    kind: spec.startsWith('s:') ? 'skeleton' : spec.startsWith('k:') ? 'keyed' : 'data',
  }));
const kindOf = (item: Item) => item.kind;
const slotsOf = (state: { items: readonly { slot: string }[] }) => state.items.map((item) => item.slot);

describe('assignRowSlots', () => {
  it('初めは種類ごとに新しい枠を作り、グループ行 / ラベル行(keyed)は行のキーを枠にする', () => {
    const state = assignRowSlots(undefined, items('a', 'b', 's:x', 'k:g1'), kindOf, false);
    expect(slotsOf(state)).toEqual(['r0', 'r1', 's2', 'kg1']);
    expect(state.next).toBe(3);
  });

  it('残った行は同じ枠のまま(並びが変わっても)、使い回さないときは入ってきた行に新しい枠を作る', () => {
    const first = assignRowSlots(undefined, items('a', 'b', 'c'), kindOf, false);
    const next = assignRowSlots(first, items('c', 'a', 'd'), kindOf, false);
    expect(slotsOf(next)).toEqual(['r2', 'r0', 'r3']);
    expect(next.next).toBe(4);
  });

  it('使い回すときは、範囲から出た行の枠を前の並びの順に入ってきた行へ渡し、足りなければ新しく作る', () => {
    const first = assignRowSlots(undefined, items('a', 'b', 'c', 'd'), kindOf, false);
    // 遠くへ飛んだ: 全部入れ替わり、1 行増えた。
    const far = assignRowSlots(first, items('w', 'x', 'y', 'z', 'v'), kindOf, true);
    expect(slotsOf(far)).toEqual(['r0', 'r1', 'r2', 'r3', 'r4']);
    // 少し進んだ: 先頭の 2 行が出て、後ろに 2 行入る(出た行の枠を使う)。
    const near = assignRowSlots(far, items('y', 'z', 'v', 'u', 't'), kindOf, true);
    expect(slotsOf(near)).toEqual(['r2', 'r3', 'r4', 'r0', 'r1']);
    expect(near.next).toBe(5);
  });

  it('データ行と読み込み中の行は互いの枠を使わず、keyed の行は使い回しに加わらない', () => {
    const first = assignRowSlots(undefined, items('a', 's:p1', 'k:g1'), kindOf, false);
    expect(slotsOf(first)).toEqual(['r0', 's1', 'kg1']);
    const next = assignRowSlots(first, items('s:p2', 'b', 'k:g2'), kindOf, true);
    expect(slotsOf(next)).toEqual(['s1', 'r0', 'kg2']);
    // キーが同じでも種類が変わったら(データ行 → ラベル行)、前の枠は使わない。
    const relabeled = assignRowSlots(next, items('k:b', 's:p2'), kindOf, true);
    expect(slotsOf(relabeled)).toEqual(['kb', 's1']);
  });

  it('同じキーが 2 回来ても、2 つ目は別の枠になる', () => {
    const first = assignRowSlots(undefined, items('a', 'b'), kindOf, false);
    const next = assignRowSlots(first, items('a', 'a'), kindOf, true);
    expect(slotsOf(next)).toEqual(['r0', 'r1']);
  });

  // 追加(大量行と Solid のスクロール 2026-12-17): スクロールの間(keepOrder)は前の並びのまま返す。
  it('keepOrder のときは枠を前の並びのまま返し(DOM を動かさない)、新しい枠は後ろへ、外すと行の順へ戻す', () => {
    const first = assignRowSlots(undefined, items('a', 'b', 'c', 'd'), kindOf, false);
    // 少し進んだ: 先頭の a が出て e が入る。出た a の枠 r0 を e が使い、並びは前のまま(r0 は先頭のまま)。
    const step = assignRowSlots(first, items('b', 'c', 'd', 'e'), kindOf, true, true);
    expect(slotsOf(step)).toEqual(['r0', 'r1', 'r2', 'r3']);
    expect(step.items.map((item) => item.key)).toEqual(['e', 'b', 'c', 'd']);
    // もう 1 行: b が出て f が入る(b の枠 r1 を f が使う)。
    const step2 = assignRowSlots(step, items('c', 'd', 'e', 'f'), kindOf, true, true);
    expect(step2.items.map((item) => item.key)).toEqual(['e', 'f', 'c', 'd']);
    // 見える行が増えた: 足りない枠は新しく作って後ろへ。
    const grown = assignRowSlots(step2, items('c', 'd', 'e', 'f', 'g'), kindOf, true, true);
    expect(slotsOf(grown)).toEqual(['r0', 'r1', 'r2', 'r3', 'r4']);
    expect(grown.items.map((item) => item.key)).toEqual(['e', 'f', 'c', 'd', 'g']);
    // 止まった(keepOrder でない): 枠はそのまま、行の順へ並べ直す。
    const idle = assignRowSlots(grown, items('c', 'd', 'e', 'f', 'g'), kindOf, true, false);
    expect(slotsOf(idle)).toEqual(['r2', 'r3', 'r0', 'r1', 'r4']);
    expect(idle.items.map((item) => item.key)).toEqual(['c', 'd', 'e', 'f', 'g']);
  });

  it('keepOrder でも keyed の行と読み込み中の行は枠のまま前の位置に残り、無くなった枠は抜ける', () => {
    const first = assignRowSlots(undefined, items('k:g1', 'a', 's:p1', 'b'), kindOf, false);
    expect(slotsOf(first)).toEqual(['kg1', 'r0', 's1', 'r2']);
    // g1 が出て、新しいグループ行 g2 と行 c が入る。
    const next = assignRowSlots(first, items('a', 's:p1', 'b', 'k:g2', 'c'), kindOf, true, true);
    expect(slotsOf(next)).toEqual(['r0', 's1', 'r2', 'kg2', 'r3']);
  });
});

describe('resolveRowDomKey', () => {
  it('ふだんは行の番号。スクロールの間に別の行になった要素だけ枠の名前で、次に使い回しても変わらない', () => {
    expect(resolveRowDomKey(undefined, 5, 'r3', true)).toBe(5);
    expect(resolveRowDomKey(5, 5, 'r3', true)).toBe(5);
    expect(resolveRowDomKey(5, 100, 'r3', true)).toBe('r3');
    expect(resolveRowDomKey('r3', 200, 'r3', true)).toBe('r3');
    // 止まったとき・アクティブセルの行になったとき(keep が false)は行の番号。
    expect(resolveRowDomKey('r3', 200, 'r3', false)).toBe(200);
  });

  it('使い回さない行の枠(行のキー)は id に使わない', () => {
    expect(resolveRowDomKey(5, 6, 'k行 のキー', true)).toBe(6);
  });
});