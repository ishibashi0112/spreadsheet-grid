import { describe, expect, it } from 'vitest';
import { bomOf, createRandom } from '../test-data/read';
import { changedRows, compareBom, explode, findChange } from './index';

const COMMON = ['FAN', 'FAN > HEAD x1', 'HEAD > SCREW x4', 'FAN > BASE x1', 'BASE > RUBBER x4', 'FAN > CORD x1'];
const before = bomOf(...COMMON, 'HEAD > MOTOR x1', 'FAN > KNOB x1', 'KNOB > SPRING x1');
const after = bomOf(...COMMON, 'HEAD > MOTOR x2', 'FAN > USB x1', 'USB > PORT x1', 'USB > WIRE x2');
const { rows, summary } = compareBom(explode(before, 'FAN'), explode(after, 'FAN'));
const keyOf = (code: string) => rows.find((row) => (row.after ?? row.before)!.code === code)!.key;
const codeOf = (key: string | undefined) => {
  const row = rows.find((other) => other.key === key);
  return (row?.after ?? row?.before)?.code;
};

describe('changedRows', () => {
  it('違いのある行と、そこまでの親だけを、元の順のまま残す', () => {
    expect(changedRows(rows).map((row) => (row.after ?? row.before)!.code).sort()).toEqual(['FAN', 'HEAD', 'KNOB', 'MOTOR', 'PORT', 'SPRING', 'USB', 'WIRE']);
    expect(changedRows(rows)).toEqual(rows.filter((row) => changedRows(rows).includes(row)));
  });

  it('違いが無ければ空', () => {
    expect(changedRows(compareBom(explode(before, 'FAN'), explode(before, 'FAN')).rows)).toEqual([]);
  });

  it('下を比べていない行と、そこまでの親は残す', () => {
    const loaded = bomOf('FAN', 'FAN > HEAD x1', 'HEAD > MOTOR x1', 'MOTOR > ROTOR x1', 'FAN > CORD x1');
    const partial = bomOf('FAN', 'FAN > HEAD x1', 'HEAD > MOTOR+ x1', 'FAN > CORD x1');
    const compared = compareBom(explode(loaded, 'FAN'), explode(partial, 'FAN'));
    expect(compared.summary.uncompared).toBe(1);
    expect(changedRows(compared.rows).map((row) => row.before!.code)).toEqual(['FAN', 'HEAD', 'MOTOR']);
  });
});

describe('findChange', () => {
  const walk = (direction: 'next' | 'previous') => {
    const seen: (string | undefined)[] = [];
    let at: string | undefined;
    for (let step = 0; step <= summary.changed + summary.added + summary.removed; step += 1) {
      const found = findChange(rows, at, direction)!;
      at = found.key;
      seen.push(`${found.number} ${codeOf(at)}`);
    }
    return seen;
  };

  it('順に回り、端まで来たら反対の端へ戻る。足した・消した組立の中身には止まらない', () => {
    const forward = walk('next');
    expect(forward).toHaveLength(4);
    expect(forward[0]).toBe('1 MOTOR');
    expect(new Set(forward.map((text) => text!.split(' ')[1]))).toEqual(new Set(['MOTOR', 'KNOB', 'USB']));
    expect(forward[3]).toBe(forward[0]);
    expect(walk('previous')).toEqual([forward[2], forward[1], forward[0], forward[2]]);
  });

  it('違いでない行からも、その行の前と後ろの違いへ移る', () => {
    expect(codeOf(findChange(rows, keyOf('FAN'), 'next')?.key)).toBe('MOTOR');
    expect(codeOf(findChange(rows, keyOf('RUBBER'), 'previous')?.key)).toBe('MOTOR');
    expect(codeOf(findChange(rows, keyOf('PORT'), 'previous')?.key)).toBe('USB');
  });

  it('知らない行からは端へ、違いが無ければ undefined', () => {
    expect(findChange(rows, 'ありません', 'next')?.number).toBe(1);
    expect(findChange(rows, 'ありません', 'previous')?.number).toBe(3);
    expect(findChange(compareBom(explode(before, 'FAN'), explode(before, 'FAN')).rows, null)).toBeUndefined();
  });

  it('どの行から始めても、並びの上でいちばん近い違いを返す(乱数で作った構成)', () => {
    const random = createRandom(7);
    for (let round = 0; round < 40; round += 1) {
      const lines = Array.from({ length: 14 }, (_, index) => ({ parent: index === 0 ? 'FAN' : random() < 0.5 ? 'FAN' : `N${Math.floor(random() * index)}`, code: `N${index}` }));
      const make = () => bomOf('FAN', ...lines.filter(() => random() > 0.15).map(({ parent, code }) => `${parent} > ${code} x${1 + Math.floor(random() * 1.3)}`));
      const compared = compareBom(explode(make(), 'FAN'), explode(make(), 'FAN'));
      const byKey = new Map(compared.rows.map((row) => [row.key, row]));
      const isPlace = (row: (typeof compared.rows)[number]) => {
        const kindAbove = row.parentKey === null ? 'same' : byKey.get(row.parentKey)!.kind;
        return row.kind !== 'same' && kindAbove !== 'added' && kindAbove !== 'removed';
      };
      const places = compared.rows.filter(isPlace);
      expect(places).toHaveLength(compared.summary.changed + compared.summary.added + compared.summary.removed);
      compared.rows.forEach((row, index) => {
        const next = compared.rows.slice(index + 1).find(isPlace) ?? places[0];
        const previous = compared.rows.slice(0, index).findLast(isPlace) ?? places.at(-1);
        expect(findChange(compared.rows, row.key, 'next')?.key).toBe(next?.key);
        expect(findChange(compared.rows, row.key, 'previous')?.key).toBe(previous?.key);
      });
      const kept = changedRows(compared.rows);
      expect(kept.every((row) => row.parentKey === null || kept.includes(byKey.get(row.parentKey)!))).toBe(true);
      expect(kept.every((row) => row.kind !== 'same' || row.changesBelow > 0)).toBe(true);
    }
  });
});