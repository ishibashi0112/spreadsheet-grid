import { describe, expect, it } from 'vitest';
import { toAggregatableNumber } from './aggregatableNumber';
import { createBlockStatsTracker, type BlockStatsColumn, type BlockStatsTotals } from './blockStats';

type Row = { a: unknown; b: unknown };

// 素直にすべて数えた結果(比べる相手)。
const naive = (rows: readonly (Row | undefined)[], order: Int32Array, columns: readonly BlockStatsColumn<Row>[]) => {
  const result: BlockStatsTotals[] = columns.map(() => ({
    count: 0,
    numericCount: 0,
    sum: 0,
    min: Number.POSITIVE_INFINITY,
    max: Number.NEGATIVE_INFINITY,
  }));
  let count = 0;
  for (const index of order) {
    const row = rows[index];
    if (row === undefined) {
      continue;
    }
    count += 1;
    columns.forEach((column, c) => {
      const numeric = column(row);
      if (numeric === undefined) {
        return;
      }
      const target = result[c];
      target.numericCount += 1;
      target.sum += numeric;
      target.min = Math.min(target.min, numeric);
      target.max = Math.max(target.max, numeric);
    });
  }
  return result.map((item) => ({ ...item, count }));
};

// 合計行と同じ読み方(数と数の文字列)と、条件付き書式と同じ読み方(有限の number だけ)。
const COLUMNS: BlockStatsColumn<Row>[] = [
  (row) => toAggregatableNumber(row.a),
  (row) => (typeof row.b === 'number' && Number.isFinite(row.b) ? row.b : undefined),
];

// 整数だけを使うので、足す順が違っても合計はぴったり同じになります。
const makeRow = (random: () => number): Row => {
  const pick = random();
  const a = pick < 0.1 ? null : pick < 0.2 ? String(Math.floor(random() * 100)) : Math.floor(random() * 1000) - 500;
  const b = random() < 0.1 ? 'x' : Math.floor(random() * 1000);
  return { a, b };
};

// 決まった乱数(mulberry32)。
const seeded = (seed: number) => {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
};

const shuffledSubset = (length: number, random: () => number, keep: number): Int32Array => {
  const picked: number[] = [];
  for (let i = 0; i < length; i += 1) {
    if (random() < keep) {
      picked.push(i);
    }
  }
  for (let i = picked.length - 1; i > 0; i -= 1) {
    const j = Math.floor(random() * (i + 1));
    [picked[i], picked[j]] = [picked[j], picked[i]];
  }
  return Int32Array.from(picked);
};

describe('createBlockStatsTracker', () => {
  it('変わった行・足した行・消した行・入っている行の変化・並べ替えのどれでも、すべて数えた結果と同じ', () => {
    const random = seeded(7);
    let rows: Row[] = Array.from({ length: 3000 }, () => makeRow(random));
    let order = shuffledSubset(rows.length, random, 0.8);
    const tracker = createBlockStatsTracker<Row>();
    const key = {};
    for (let step = 0; step < 200; step += 1) {
      const kind = Math.floor(random() * 6);
      if (kind === 0) {
        // 何行かを新しいオブジェクトに。
        rows = rows.slice();
        for (let k = 0; k < 5; k += 1) {
          rows[Math.floor(random() * rows.length)] = makeRow(random);
        }
      } else if (kind === 1) {
        // 末尾に足す。
        rows = [...rows, ...Array.from({ length: 1 + Math.floor(random() * 300) }, () => makeRow(random))];
        order = shuffledSubset(rows.length, random, 0.8);
      } else if (kind === 2) {
        // 途中を消す。
        const at = Math.floor(random() * rows.length);
        rows = [...rows.slice(0, at), ...rows.slice(at + 1 + Math.floor(random() * 300))];
        order = shuffledSubset(rows.length, random, 0.8);
      } else if (kind === 3) {
        // 絞り込みが変わる。
        order = shuffledSubset(rows.length, random, 0.3 + random() * 0.7);
      } else if (kind === 4) {
        // 並べ替えだけ(入っている行は同じ)。
        order = Int32Array.from(order).reverse();
      } else {
        // 何も変えない。
      }
      expect(tracker.update(rows, order, COLUMNS, key)).toEqual(naive(rows, order, COLUMNS));
    }
  });

  it('同じ配列のまま order だけが変わったら(並べ替え・絞り込み)、すべて数え直す(その場で書き換えた行も合う。2.0.2 と同じ)', () => {
    const random = seeded(3);
    const rows = Array.from({ length: 2000 }, () => makeRow(random));
    const order = shuffledSubset(rows.length, random, 1);
    let reads = 0;
    const columns: BlockStatsColumn<Row>[] = [(row) => (reads += 1, toAggregatableNumber(row.a))];
    const tracker = createBlockStatsTracker<Row>();
    tracker.update(rows, order, columns, columns);
    // 同じ配列のまま行をその場で書き換えてから並べ替える。
    (rows[5] as { a: unknown }).a = 123_456;
    reads = 0;
    const sorted = Int32Array.from(order).reverse();
    const totals = tracker.update(rows, sorted, columns, columns);
    expect(reads).toBe(rows.length);
    expect(totals).toEqual(naive(rows, sorted, columns));
    // 同じ配列のまま書き換えてから絞り込む(行 5 は残す)。
    (rows[5] as { a: unknown }).a = -7;
    const filtered = Int32Array.from(sorted).filter((index) => index === 5 || index % 3 !== 0);
    expect(tracker.update(rows, filtered, columns, columns)).toEqual(naive(rows, filtered, columns));
  });

  it('1 行だけ変えたら、その行の区切りだけを読む', () => {
    const random = seeded(5);
    const rows = Array.from({ length: 100_000 }, () => makeRow(random));
    const order = shuffledSubset(rows.length, random, 1);
    let reads = 0;
    const columns: BlockStatsColumn<Row>[] = [(row) => (reads += 1, toAggregatableNumber(row.a))];
    const tracker = createBlockStatsTracker<Row>();
    tracker.update(rows, order, columns, columns);
    reads = 0;
    const next = rows.slice();
    next[50_000] = { a: 123456, b: 0 };
    const totals = tracker.update(next, order, columns, columns);
    expect(reads).toBeLessThanOrEqual(256);
    expect(totals).toEqual(naive(next, order, columns));
  });

  it('行をその場で書き換えて新しい配列を渡したら、すべて数え直す', () => {
    const rows: Row[] = [
      { a: 1, b: 1 },
      { a: 2, b: 2 },
    ];
    const order = Int32Array.from([0, 1]);
    const tracker = createBlockStatsTracker<Row>();
    expect(tracker.update(rows, order, COLUMNS, COLUMNS)[0].sum).toBe(3);
    rows[0].a = 10;
    expect(tracker.update(rows.slice(), order, COLUMNS, COLUMNS)[0].sum).toBe(12);
  });

  it('列(columnsKey)が変わったら、すべて数え直す', () => {
    const rows: Row[] = [
      { a: 1, b: 5 },
      { a: 2, b: 7 },
    ];
    const order = Int32Array.from([0, 1]);
    const tracker = createBlockStatsTracker<Row>();
    tracker.update(rows, order, COLUMNS, 'first');
    const swapped: BlockStatsColumn<Row>[] = [(row) => toAggregatableNumber(row.b)];
    expect(tracker.update(rows, order, swapped, 'second')).toEqual(naive(rows, order, swapped));
  });

  it('undefined の行と、order に無い行は数えない', () => {
    const rows = [{ a: 1, b: 1 }, undefined, { a: 4, b: 4 }, { a: 8, b: 8 }] as unknown as Row[];
    const order = Int32Array.from([3, 1, 0]);
    const totals = createBlockStatsTracker<Row>().update(rows, order, COLUMNS, COLUMNS);
    expect(totals[0]).toEqual({ count: 2, numericCount: 2, sum: 9, min: 1, max: 8 });
  });
});