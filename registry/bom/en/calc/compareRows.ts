// Behavior of a comparison screen, without any looks: keep only the differences, and step to the previous / next one.
import type { BomCompareRow } from './compareBom';

/**
 * Keeps the rows that differ and the parents leading to them. The contents of added and removed assemblies and rows that were not compared (`uncompared`) stay too.
 */
export const changedRows = <A, B = A>(rows: readonly BomCompareRow<A, B>[]): BomCompareRow<A, B>[] => {
  const parents = new Set<string>();
  const kept: BomCompareRow<A, B>[] = [];
  // Parents always come before their children, so one pass from the end is enough.
  for (let index = rows.length - 1; index >= 0; index -= 1) {
    const row = rows[index]!;
    if (row.kind !== 'same' || row.uncompared || parents.has(row.key)) {
      kept.push(row);
      if (row.parentKey !== null) {
        parents.add(row.parentKey);
      }
    }
  }
  return kept.reverse();
};

export type BomChangePlace = {
  key: string;
  /** Which difference this is, counted from the top (from 1). The total is `changed + added + removed` of `summary`. */
  number: number;
};

/**
 * Returns the difference after (or before) the row `from`. It wraps around at the ends, and starts from an end when there is no `from`.
 * It stops at an added or removed assembly once, not at each row inside it. Returns `undefined` when nothing differs.
 */
export const findChange = (
  rows: readonly BomCompareRow<unknown>[],
  from: string | null | undefined,
  direction: 'next' | 'previous' = 'next',
): BomChangePlace | undefined => {
  const inside = new Set<string | null>();
  const places: string[] = [];
  let passed = 0; // differences before the row `from`
  let at: string | undefined;
  for (const { key, parentKey, kind } of rows) {
    if (key === from) {
      at = key;
      passed = places.length;
    }
    if (kind === 'added' || kind === 'removed') {
      inside.add(key);
    }
    if (kind !== 'same' && !inside.has(parentKey)) {
      places.push(key);
    }
  }
  if (places.length === 0) {
    return undefined;
  }
  // Next: if `from` is itself a difference, the one after it. Previous: the last one before `from`.
  const index = direction === 'next' ? (at === undefined ? 0 : passed + (places[passed] === at ? 1 : 0)) : passed - 1;
  const wrapped = (index + places.length) % places.length;
  return { key: places[wrapped]!, number: wrapped + 1 };
};