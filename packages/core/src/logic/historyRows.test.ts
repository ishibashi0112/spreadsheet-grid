import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createHistoryRowsStore } from './historyRows';

type Row = { id: number; value: number };

const makeRows = (count: number): Row[] => Array.from({ length: count }, (_, id) => ({ id, value: id }));
const edit = (rows: Row[], index: number, value: number) => {
  const next = rows.slice();
  next[index] = { ...next[index], value };
  return next;
};

// 差分にした配列がもう使われていない(GC で消えた)ときの読み方を確かめるため、WeakRef を「すぐ消える」ものにします。
class GoneRef {
  deref() {
    return undefined;
  }
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('createHistoryRowsStore', () => {
  it('前の配列は差分で持ち、読むと同じ中身になる(配列が残っていればその配列)', () => {
    const store = createHistoryRowsStore<Row>();
    const a0 = makeRows(1000);
    const a1 = edit(a0, 10, -1);
    const a2 = edit(a1, 500, -2);
    const s0 = store.capture(a0);
    const s1 = store.capture(a1);
    const s2 = store.capture(a2);
    expect(s0.full).toBeNull();
    expect(s0.patch?.index.length).toBe(1);
    expect(s1.full).toBeNull();
    expect(s2.full).toBe(a2);
    // 配列がまだ残っている(このテストが持っている)ので同じ配列。
    expect(store.read(s0)).toBe(a0);
    expect(store.read(s1)).toBe(a1);
  });

  it('配列が消えていれば、そのまま持つ配列を写して差分を当てる', () => {
    vi.stubGlobal('WeakRef', GoneRef);
    const store = createHistoryRowsStore<Row>();
    const a0 = makeRows(1000);
    const a1 = edit(a0, 10, -1);
    const a2 = edit(a1, 500, -2);
    const s0 = store.capture(a0);
    const s1 = store.capture(a1);
    store.capture(a2);
    const r0 = store.read(s0);
    expect(r0).not.toBe(a0);
    expect(r0).toEqual(a0);
    // 行は同じオブジェクト(変えていない行も、変えた行の前の行も)。
    expect(r0[10]).toBe(a0[10]);
    expect(r0[500]).toBe(a0[500]);
    expect(store.read(s1)).toEqual(a1);
  });

  it('adopt で戻した配列を head にすると、前の head が差分になり、どれも読める', () => {
    vi.stubGlobal('WeakRef', GoneRef);
    const store = createHistoryRowsStore<Row>();
    const a0 = makeRows(200);
    const a1 = edit(a0, 1, 100);
    const a2 = edit(a1, 2, 200);
    const s0 = store.capture(a0);
    const s1 = store.capture(a1);
    const s2 = store.capture(a2);
    // 元に戻す 2 回(a2 → a1 → a0)。
    const r1 = store.read(s1);
    store.adopt(s1, r1);
    expect(s2.full).toBeNull();
    const r0 = store.read(s0);
    store.adopt(s0, r0);
    expect(r0).toEqual(a0);
    // やり直す(a0 → a1 → a2)。
    const back1 = store.read(s1);
    store.adopt(s1, back1);
    expect(back1).toEqual(a1);
    expect(store.read(s2)).toEqual(a2);
    expect(store.read(s0)).toEqual(a0);
  });

  it('長さが違う配列と、半分より多く違う配列はそのまま持つ', () => {
    const store = createHistoryRowsStore<Row>();
    const a0 = makeRows(10);
    const s0 = store.capture(a0);
    const a1 = [...a0, { id: 10, value: 10 }];
    store.capture(a1);
    expect(s0.full).toBe(a0);
    const s1 = store.capture(a1);
    const a2 = a1.map((row) => ({ ...row, value: row.value + 1 }));
    store.capture(a2);
    expect(s1.full).toBe(a1);
  });

  it('同じ配列を続けて覚えると同じ snapshot', () => {
    const store = createHistoryRowsStore<Row>();
    const a0 = makeRows(5);
    expect(store.capture(a0)).toBe(store.capture(a0));
    expect(store.is(store.capture(a0), a0)).toBe(true);
  });

  // 総点検 PF-01: 大きな配列の比べは暇なときに回します。
  describe('大きな配列', () => {
    const COUNT = 30_000;
    beforeEach(() => {
      vi.useFakeTimers();
      vi.stubGlobal('WeakRef', GoneRef);
    });
    afterEach(() => {
      vi.useRealTimers();
    });

    it('覚えた時点では比べず、暇なときに差分にする(どの時点でも読める)', () => {
      const store = createHistoryRowsStore<Row>();
      const a0 = makeRows(COUNT);
      const a1 = edit(a0, 1, -1);
      const a2 = edit(a1, 2, -2);
      const s0 = store.capture(a0);
      const s1 = store.capture(a1);
      const s2 = store.capture(a2);
      expect([s0.full, s1.full, s2.full]).toEqual([a0, a1, a2]);
      expect(store.read(s0)).toBe(a0);
      vi.runAllTimers();
      expect([s0.full, s1.full]).toEqual([null, null]);
      expect([s0.patch?.index.length, s1.patch?.index.length]).toEqual([1, 1]);
      expect(store.read(s0)).toEqual(a0);
      expect(store.read(s1)).toEqual(a1);
    });

    it('差分にする前に元に戻しても、やり直しても読める', () => {
      const store = createHistoryRowsStore<Row>();
      const arrays = [makeRows(COUNT)];
      for (let i = 1; i <= 3; i += 1) {
        arrays.push(edit(arrays[i - 1], i, -i));
      }
      const snapshots = arrays.map((rows) => store.capture(rows));
      const check = () => snapshots.forEach((snapshot, i) => expect(store.read(snapshot)).toEqual(arrays[i]));
      // 3 → 2 → 1(待っている間)→ 差分にする → 2 → 1 → 0 → 3
      store.adopt(snapshots[2], store.read(snapshots[2]));
      store.adopt(snapshots[1], store.read(snapshots[1]));
      check();
      vi.runAllTimers();
      expect(snapshots.map((snapshot) => snapshot.full !== null)).toEqual([false, true, false, false]);
      check();
      for (const at of [2, 1, 0, 3]) {
        store.adopt(snapshots[at], store.read(snapshots[at]));
      }
      vi.runAllTimers();
      expect(snapshots.map((snapshot) => snapshot.full !== null)).toEqual([false, false, false, true]);
      check();
    });

    it('続けて覚えても、そのまま持つのは決まった数まで。reset の後は比べない', () => {
      const store = createHistoryRowsStore<Row>();
      const first = makeRows(COUNT);
      const snapshots = Array.from({ length: 10 }, (_, i) => store.capture(edit(first, i, -1)));
      expect(snapshots.filter((snapshot) => snapshot.full !== null)).toHaveLength(5);
      store.reset();
      vi.runAllTimers();
      expect(snapshots.filter((snapshot) => snapshot.full !== null)).toHaveLength(5);
    });
  });
});