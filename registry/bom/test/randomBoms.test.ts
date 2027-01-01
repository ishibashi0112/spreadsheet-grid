// 乱数で作った構成表 300 組で、素朴に書いた計算(1 行ずつ再帰でたどるだけ)と同じ答えになるかを確かめます。
// 乱数の種は固定なので、いつ動かしても同じ組になります。
import { describe, expect, it } from 'vitest';
import { compareBom } from '../ja/calc/compareBom';
import { explode } from '../ja/calc/explode';
import { readBom } from '../ja/calc/read/readBom';
import { partTotals, productsUsing } from '../ja/calc/totals';
import type { Bom, BomRow } from '../ja/calc/types';
import { whereUsed } from '../ja/calc/whereUsed';

type Line = { up: string; code: string; qty: number; pos: string | null };
type Step = { level: number; code: string; parent: string | null; qty: number; totalQty: number };

const createRandom = (seed: number) => {
  let state = seed;
  const next = () => {
    state = (state * 1103515245 + 12345) & 0x7fffffff;
    return state / 0x7fffffff;
  };
  return { next, below: (limit: number) => Math.floor(next() * limit) };
};

/** 輪の無い構成表を作ります(番号の小さい方が親)。同じ組立の中に、位置の違う同じ品番も出てきます。 */
const createTable = (random: ReturnType<typeof createRandom>): Line[] => {
  const lines: Line[] = [];
  const count = 3 + random.below(9);
  for (let up = 0; up < count; up += 1) {
    for (let down = up + 1; down < count; down += 1) {
      if (random.next() < 0.3) {
        const times = random.next() < 0.12 ? 2 : 1;
        for (let time = 1; time <= times; time += 1) {
          lines.push({
            up: `P${up}`,
            code: `P${down}`,
            qty: [1, 2, 3, 0.5, 4][random.below(5)]!,
            pos: times > 1 ? String(time) : null,
          });
        }
      }
    }
  }
  return lines;
};

const read = (lines: readonly Line[]) =>
  readBom(lines, { shape: 'parent', parent: 'up', code: 'code', qty: 'qty', pos: 'pos' });

const toSteps = (rows: readonly BomRow<unknown>[]): Step[] =>
  rows.map(({ level, code, parent, qty, totalQty }) => ({ level, code, parent, qty, totalQty }));

const explodeSlowly = (lines: readonly Line[], start: string): Step[] => {
  const steps: Step[] = [];
  const go = (code: string, level: number, qty: number, totalQty: number, parent: string | null) => {
    steps.push({ level, code, parent, qty, totalQty });
    for (const line of lines.filter(({ up }) => up === code)) {
      go(line.code, level + 1, line.qty, totalQty * line.qty, code);
    }
  };
  go(start, 0, 1, 1, null);
  return steps;
};

const whereUsedSlowly = (lines: readonly Line[], start: string): Step[] => {
  const steps: Step[] = [];
  const go = (code: string, level: number, qty: number, totalQty: number, parent: string | null) => {
    steps.push({ level, code, parent, qty, totalQty });
    const uses = new Map<string, number>();
    for (const line of lines.filter((candidate) => candidate.code === code)) {
      uses.set(line.up, (uses.get(line.up) ?? 0) + line.qty);
    }
    uses.forEach((useQty, up) => go(up, level + 1, useQty, totalQty * useQty, code));
  };
  go(start, 0, 1, 1, null);
  return steps;
};

const random = createRandom(7);
const cases = Array.from({ length: 300 }, () => createTable(random)).filter((lines) => lines.length > 0);
const topOf = (lines: readonly Line[]) => lines.find(({ up }) => !lines.some(({ code }) => code === up))!.up;

describe('乱数で作った構成表', () => {
  it('正展開は、素朴な計算と同じ行になる(製品からでも、途中の組立からでも)', () => {
    for (const lines of cases) {
      const bom = read(lines);
      for (const start of new Set(lines.map(({ up }) => up))) {
        const { rows } = explode(bom, start);
        expect(toSteps(rows)).toEqual(explodeSlowly(lines, start));
        expect(new Set(rows.map(({ key }) => key)).size).toBe(rows.length);
      }
    }
  });

  it('逆展開は、素朴な計算と同じ行になる', () => {
    const sorted = (steps: readonly Step[]) => steps.map((step) => JSON.stringify(step)).sort();
    for (const lines of cases) {
      const bom = read(lines);
      for (const code of new Set(lines.map((line) => line.code))) {
        expect(sorted(toSteps(whereUsed(bom, code).rows))).toEqual(sorted(whereUsedSlowly(lines, code)));
      }
    }
  });

  it('部品の合計と、使っている製品の数は、正展開の累積数の合計と同じになる', () => {
    for (const lines of cases) {
      const bom = read(lines);
      const top = topOf(lines);
      const steps = explodeSlowly(lines, top);
      const totalOf = (code: string) =>
        steps.filter((step) => step.code === code).reduce((sum, { totalQty }) => sum + totalQty, 0);
      const parts = partTotals(bom, top).rows;
      expect(parts.map(({ code }) => code).sort()).toEqual(
        [...new Set(steps.map(({ code }) => code))].filter((code) => !lines.some(({ up }) => up === code)).sort(),
      );
      for (const part of parts) {
        expect(part.totalQty).toBeCloseTo(totalOf(part.code), 9);
        const product = productsUsing(bom, part.code).rows.find(({ code }) => code === top);
        expect(product?.totalQty).toBeCloseTo(totalOf(part.code), 9);
      }
    }
  });

  it('ほかの持ち方に書き出して読み直しても同じ行になり、比べても違いは 0 件', () => {
    for (const lines of cases) {
      const top = topOf(lines);
      const before = explode(read(lines), top);
      const { rows } = before;
      const again: Bom<unknown>[] = [
        readBom(rows, { shape: 'ready' }),
        readBom(rows, { shape: 'level', level: 'level', code: 'code', qty: 'qty', pos: 'pos' }),
        readBom(rows, { shape: 'level', level: 'level', code: 'code', qty: 'totalQty', pos: 'pos', qtyPer: 'top' }),
        readBom(rows, { shape: 'id', id: 'key', parentId: 'parentKey', code: 'code', qty: 'qty', pos: 'pos' }),
      ];
      for (const bom of again) {
        const after = explode(bom, top);
        expect(toSteps(after.rows)).toEqual(toSteps(rows));
        expect(compareBom(before, after).summary).toMatchObject({ same: rows.length, changed: 0, added: 0, removed: 0 });
      }
    }
  });

  it('明細を 1 つ直すと、その明細が出てくる場所の数だけ違いになり、直した所は 1 つと数える', () => {
    for (const lines of cases) {
      const top = topOf(lines);
      const before = explode(read(lines), top);
      const target = before.rows[1 + random.below(before.rows.length - 1)]!;
      const isTarget = (up: string | null, code: string, pos: string | null | undefined) =>
        up === target.parent && code === target.code && (pos ?? null) === (target.pos ?? null);
      const after = explode(
        read(lines.map((line) => (isTarget(line.up, line.code, line.pos) ? { ...line, qty: line.qty + 1 } : line))),
        top,
      );
      expect(compareBom(before, after).summary).toMatchObject({
        changed: before.rows.filter((row) => isTarget(row.parent, row.code, row.pos)).length,
        added: 0,
        removed: 0,
        distinct: 1,
      });
    }
  });
});