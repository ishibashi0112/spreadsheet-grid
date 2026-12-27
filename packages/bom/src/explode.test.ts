import { describe, expect, it } from 'vitest';
import { MASTER_AFTER, MASTER_BEFORE } from '../test-data/products';
import { bomOf, createRandom, readMaster, show } from '../test-data/read';
import { explode, partTotals, productsUsing, readBom, rollUp, whereUsed, type BomTotals } from './index';

const FAN = bomOf('FAN > HEAD x2', 'HEAD > MOTOR', 'HEAD > SCREW x4', 'FAN > BASE', 'BASE > SCREW x6');
const before = readMaster(MASTER_BEFORE);
const after = readMaster(MASTER_AFTER);
const sums = ({ rows }: BomTotals<unknown>) => rows.map(({ code, totalQty, places }) => [code, totalQty, places]);

describe('正展開', () => {
  it('上から下へ、員数と累積数を出す', () => {
    expect(show(explode(FAN, 'FAN').rows)).toEqual(['FAN 1 1', ' HEAD 2 2', '  MOTOR 1 2', '  SCREW 4 8', ' BASE 1 1', '  SCREW 6 6']);
  });
  it('台数と、開く深さ', () => {
    const { rows, truncated } = explode(FAN, 'FAN', { depth: 1, units: 10 });
    expect(show(rows)).toEqual(['FAN 1 10', ' HEAD 2 20', ' BASE 1 10']);
    expect(rows.map(({ hasChildren, hasMore }) => [hasChildren, hasMore])).toEqual([[true, false], [false, true], [false, true]]);
    expect(truncated).toBe(false);
  });
  it('途中の組立から始めると、その組立が 0 段目・1 個になる', () => {
    expect(show(explode(FAN, 'HEAD').rows)).toEqual(['HEAD 1 1', ' MOTOR 1 1', ' SCREW 4 4']);
    expect(show(explode(FAN, 'SCREW').rows)).toEqual(['SCREW 1 1']);
  });
  it('同じ場所の行は、開く深さを変えても同じキーになる', () => {
    const keys = (depth?: number) => explode(before, 'TF-100', { depth }).rows.map(({ key }) => key);
    expect(new Set(keys()).size).toBe(35);
    expect(keys(2).every((key) => keys().includes(key))).toBe(true);
    expect(keys().filter((key) => key.includes('P530'))).toEqual(['TF-100/A400/A500/P530', 'TF-100/A400/A500/P530#2']);
  });
  it('品番に区切りの文字があっても、キーはぶつからない', () => {
    const bom = readBom([['T', 'A/B'], ['T', 'A'], ['A', 'B'], ['T', 'B'], ['T', 'B'], ['T', 'B#2'], ['T', '~1'], ['T', '/']].map(([parent, code]) => ({ parent, code })), { shape: 'parent', parent: 'parent', code: 'code' });
    const { rows } = explode(bom, 'T');
    expect(new Set(rows.map(({ key }) => key)).size).toBe(rows.length);
  });
  it('支給品などは中を開かない。始めの品目には使わない', () => {
    const stopAt = ({ code }: { code: string }) => code === 'HEAD';
    expect(show(explode(FAN, 'FAN', { stopAt }).rows)).toEqual(['FAN 1 1', ' HEAD 2 2', ' BASE 1 1', '  SCREW 6 6']);
    expect(explode(FAN, 'HEAD', { stopAt }).rows).toHaveLength(3);
    expect(sums(partTotals(FAN, 'FAN', { stopAt }))).toEqual([['HEAD', 2, 1], ['SCREW', 6, 1]]);
  });
  it('行の数の上限で止めて知らせる', () => {
    expect(explode(before, 'TF-100', { maxRows: 5 })).toMatchObject({ rows: { length: 5 }, truncated: true });
    expect(explode(before, 'TF-100', { maxRows: 35 })).toMatchObject({ rows: { length: 35 }, truncated: false });
  });
  it('知らない品番は、行の無い一覧', () => {
    expect(explode(FAN, 'ZZZ')).toEqual({ rows: [], truncated: false, loops: 0 });
    expect(whereUsed(FAN, 'ZZZ')).toEqual({ rows: [], truncated: false, loops: 0 });
    expect(partTotals(FAN, 'ZZZ')).toEqual({ rows: [], uncounted: [] });
    expect(productsUsing(FAN, 'ZZZ')).toEqual({ rows: [], uncounted: [] });
    expect(rollUp(FAN, 'ZZZ', () => 1)).toEqual({ total: 0, missing: ['ZZZ'], uncounted: [] });
  });
  it('小数の員数は、足しても掛けても端数が出ない', () => {
    const bom = bomOf('F > W x0.1', 'W > X x3', 'F > Y x0.7', 'Y > X x0.1');
    expect(show(explode(bom, 'F').rows)).toEqual(['F 1 1', ' W 0.1 0.1', '  X 3 0.3', ' Y 0.7 0.7', '  X 0.1 0.07']);
    expect(sums(partTotals(bom, 'F'))).toEqual([['X', 0.37, 2]]);
  });
  it('とても深い構成でも落ちない', () => {
    const bom = bomOf(...Array.from({ length: 5000 }, (_, index) => `N${index} > N${index + 1}`));
    expect(explode(bom, 'N0')).toMatchObject({ rows: { length: 1001 }, truncated: true });
    expect(whereUsed(bom, 'N5000')).toMatchObject({ rows: { length: 1001 }, truncated: true });
    expect(sums(partTotals(bom, 'N0'))).toEqual([['N5000', 1, 1]]);
  });
});

describe('逆展開', () => {
  it('下から上へ、使っている組立をたどる', () => {
    expect(show(whereUsed(FAN, 'SCREW').rows)).toEqual(['SCREW 1 1', ' HEAD 4 4', '  FAN 2 8', ' BASE 6 6', '  FAN 1 6']);
    expect(show(whereUsed(FAN, 'SCREW', { depth: 1 }).rows)).toEqual(['SCREW 1 1', ' HEAD 4 4', ' BASE 6 6']);
    expect(sums(productsUsing(FAN, 'SCREW'))).toEqual([['FAN', 14, 2]]);
    expect(sums(productsUsing(FAN, 'FAN'))).toEqual([]);
  });
  it('ベアリングが、どの製品に何個入るか', () => {
    expect(show(whereUsed(before, 'P330').rows)).toEqual(['P330 1 1', ' A300 2 2', '  A100 1 2', '   TF-100 1 2', '   WF-200 1 2', '  A110 1 2', '   CF-300 2 4']);
    expect(productsUsing(before, 'P330').rows.map(({ code, totalQty, data }) => [code, totalQty, data?.name, data?.soldAt])).toEqual([
      ['CF-300', 4, 'サーキュレーター', '通販'],
      ['TF-100', 2, '卓上ファン', '量販店'],
      ['WF-200', 2, '壁掛けファン', '量販店、施設'],
    ]);
    expect(productsUsing(after, 'P330').rows).toEqual([]);
  });
  it('同じ組立の中の 2 行は 1 行にまとめ、員数を足す', () => {
    expect(whereUsed(before, 'P530', { depth: 1 }).rows.map(({ code, qty, places }) => [code, qty, places])).toEqual([['P530', 1, 1], ['A500', 3, 2], ['A510', 2, 1]]);
  });
  it('単品でも売る製品は、ほかの製品の中にあっても出る', () => {
    expect(sums(productsUsing(before, 'P530'))).toEqual([['CF-300', 3, 2], ['RM-10', 2, 1], ['TF-100', 3, 2], ['WF-200', 5, 3]]);
  });
  it('同じ品番で中身の違う組立は、まとめて探す', () => {
    const rows = [[0, 'X', 1], [1, 'A', 1], [2, 'B', 2], [1, 'A', 1], [2, 'C', 3]].map(([level, code, qty]) => ({ level, code, qty }));
    const bom = readBom(rows, { shape: 'level', level: 'level', code: 'code', qty: 'qty' });
    expect(show(explode(bom, 'X').rows)).toEqual(['X 1 1', ' A 1 1', '  B 2 2', ' A 1 1', '  C 3 3']);
    expect(sums(productsUsing(bom, 'A'))).toEqual([['X', 2, 2]]);
    expect(sums(partTotals(bom, 'X', { assemblies: true }))).toEqual([['A', 2, 2], ['B', 2, 1], ['C', 3, 1]]);
  });
});

describe('部品の合計と積み上げ', () => {
  it('台数を掛けた合計', () => {
    expect(sums(partTotals(FAN, 'FAN', { units: 3 }))).toEqual([['MOTOR', 6, 1], ['SCREW', 42, 2]]);
    expect(partTotals(FAN, 'FAN', { assemblies: true }).rows.map(({ code, isAssembly }) => [code, isAssembly])).toEqual([['BASE', true], ['HEAD', true], ['MOTOR', false], ['SCREW', false]]);
  });
  it('単価と重さを積み上げ、値の無い部品を知らせる', () => {
    const price: Record<string, string> = { MOTOR: '1200.50', SCREW: '3' };
    expect(rollUp(FAN, 'FAN', (_, { code }) => price[code])).toEqual({ total: 2443, missing: [], uncounted: [] });
    expect(rollUp(FAN, 'FAN', (_, { code }) => (code === 'SCREW' ? 0.1 : null), { units: 10 })).toEqual({ total: 14, missing: ['MOTOR'], uncounted: [] });
    expect(rollUp(before, 'CF-300', (row) => (row?.code === 'P330' ? 10 : 0)).total).toBe(40);
    expect(rollUp(FAN, 'FUN', () => 1)).toEqual({ total: 0, missing: ['FUN'], uncounted: [] });
  });
});

describe('親子が輪になっているデータ', () => {
  const bom = bomOf('X > A x2', 'A > B', 'B > A', 'X > S x3', 'B > S');
  it('展開は同じ品番に戻った所で止め、知らせる', () => {
    const down = explode(bom, 'X');
    expect(show(down.rows)).toEqual(['X 1 1', ' A 2 2', '  B 1 2', '   A 1 2', '   S 1 2', ' S 3 3']);
    expect(down.loops).toBe(1);
    expect(down.rows[3]).toMatchObject({ loop: true, hasChildren: false, hasMore: false });
    expect(whereUsed(bom, 'B').loops).toBe(1);
  });
  it('合計は、数えられなかった品番を知らせる', () => {
    expect(partTotals(bom, 'X')).toEqual({ rows: [], uncounted: ['A', 'B', 'S'] });
    expect(productsUsing(bom, 'S').uncounted).toEqual(['A', 'B', 'X']);
    expect(rollUp(bom, 'X', () => 1)).toEqual({ total: 0, missing: [], uncounted: ['A', 'B', 'S'] });
  });
});

describe('でたらめな構成で、1 行ずつ数えた答えと比べる', () => {
  for (const seed of [1, 2, 3, 4, 5, 6, 7, 8]) {
    it(`種 ${seed}`, () => {
      const random = createRandom(seed);
      const lines: string[] = [];
      for (let from = 0; from < 24; from += 1) {
        for (let to = from + 1; to < 24; to += 1) {
          if (random() < 0.13) {
            lines.push(`N${from} > N${to} x${1 + Math.floor(random() * 4)}`);
          }
        }
      }
      const bom = bomOf(...lines);
      expect(bom.products.length).toBeGreaterThan(0);
      for (const top of bom.products) {
        const { rows } = explode(bom, top.id);
        const counted = new Map<string, [number, number]>();
        const parts = new Map<string, number>();
        for (const { code, totalQty, hasChildren } of rows.slice(1)) {
          const [qty, places] = counted.get(code) ?? [0, 0];
          counted.set(code, [qty + totalQty, places + 1]);
          if (!hasChildren) {
            parts.set(code, (parts.get(code) ?? 0) + totalQty);
          }
        }
        expect(new Map(partTotals(bom, top.id, { assemblies: true }).rows.map(({ code, totalQty, places }) => [code, [totalQty, places]]))).toEqual(counted);
        expect(new Map(partTotals(bom, top.id).rows.map(({ code, totalQty }) => [code, totalQty]))).toEqual(parts);
        // 正展開で数えた数と、逆展開で数えた数は同じになります。
        for (const [code, [qty, places]] of counted) {
          expect(productsUsing(bom, code).rows.find((row) => row.code === top.code)).toMatchObject({ totalQty: qty, places });
          const up = whereUsed(bom, code).rows.filter((row) => row.code === top.code);
          expect(up.reduce((sum, row) => sum + row.totalQty, 0)).toBe(qty);
        }
      }
    });
  }
});