// Counting without expanding rows: totals by part, products that use a part, and rolling up prices or weights.
//   Quantities are passed on once in the order of the links, so an assembly used in thousands of places costs no more than its lines.
import { cleanNumber, toNumber } from './numbers';
import type { Bom, BomItem } from './types';
import { findItems } from './whereUsed';

export type BomTotal<T> = {
  id: string;
  code: string;
  /** With `partTotals`, how many go into the starting item altogether. With `productsUsing`, how many of the searched part go into one of this product. */
  totalQty: number;
  /** In how many places it would appear when exploded. */
  places: number;
  data: T | undefined;
  /** Whether it is an assembly with contents. */
  isAssembly: boolean;
  /** It has contents that are not in the loaded data (it is counted as a part). */
  hasMore: boolean;
};
export type BomTotals<T> = {
  /** In order of part number. */
  rows: BomTotal<T>[];
  /** Part numbers that could not be counted because of a loop. If not empty, the totals are incomplete. */
  uncounted: string[];
};
export type PartTotalsOptions<T> = {
  /** Number of units. Default: 1. */
  units?: number | undefined;
  /** Also count the assemblies on the way. By default only the parts at the bottom are counted. */
  assemblies?: boolean | undefined;
  /** Items for which this returns true are not opened; the item itself is counted as one part. */
  stopAt?: ((item: BomItem<T>) => boolean) | undefined;
};

type Sum = { qty: number; places: number };
type Step<T> = { item: BomItem<T>; qty: number };

const flow = <T,>(start: readonly BomItem<T>[], qty: number, next: (item: BomItem<T>) => Step<T>[]) => {
  const waiting = new Map<BomItem<T>, number>();
  const sums = new Map<BomItem<T>, Sum>();
  for (const item of start) {
    waiting.set(item, 0);
    sums.set(item, { qty, places: 1 });
  }
  const todo = [...start];
  while (todo.length > 0) {
    for (const { item } of next(todo.pop()!)) {
      const count = waiting.get(item);
      if (count === undefined) {
        todo.push(item);
      }
      waiting.set(item, (count ?? 0) + 1);
    }
  }
  // An item passes its quantity down once everything that flows into it has arrived. Items in a loop never get there.
  const ready = start.filter((item) => waiting.get(item) === 0);
  const done = new Map<BomItem<T>, Sum>();
  while (ready.length > 0) {
    const item = ready.pop()!;
    const sum = sums.get(item)!;
    done.set(item, sum);
    for (const step of next(item)) {
      const into = sums.get(step.item) ?? { qty: 0, places: 0 };
      into.qty = cleanNumber(into.qty + sum.qty * step.qty);
      into.places += sum.places;
      sums.set(step.item, into);
      const left = waiting.get(step.item)! - 1;
      waiting.set(step.item, left);
      if (left === 0) {
        ready.push(step.item);
      }
    }
  }
  return { done, uncounted: [...waiting.keys()].filter((item) => !done.has(item)) };
};

const byText = (a: string, b: string): number => (a < b ? -1 : a > b ? 1 : 0);

const toTotals = <T,>(sums: Iterable<[BomItem<T>, Sum]>, uncounted: readonly BomItem<T>[]): BomTotals<T> => {
  const rows = new Map<string, BomTotal<T>>();
  for (const [item, { qty, places }] of sums) {
    const row = rows.get(item.code);
    if (row) {
      row.totalQty = cleanNumber(row.totalQty + qty);
      row.places += places;
      row.isAssembly ||= item.lines.length > 0 || item.hasMore;
      row.hasMore ||= item.hasMore;
    } else {
      const { id, code, data, hasMore } = item;
      rows.set(code, { id, code, totalQty: qty, places, data, isAssembly: item.lines.length > 0 || hasMore, hasMore });
    }
  }
  return {
    rows: [...rows.values()].sort((a, b) => byText(a.code, b.code)),
    uncounted: [...new Set(uncounted.map((item) => item.code))].sort(byText),
  };
};

const countParts = <T,>(top: BomItem<T>, options: PartTotalsOptions<T>) => {
  const { units = 1, stopAt } = options;
  const isClosed = (item: BomItem<T>): boolean => item.lines.length === 0 || (item !== top && stopAt?.(item) === true);
  const { done, uncounted } = flow([top], units, (item) =>
    isClosed(item) ? [] : item.lines.map((line) => ({ item: line.child, qty: line.qty })),
  );
  return { done, uncounted, isClosed };
};

/** Totals by part: which parts, and how many of each, it takes to make `units` of `item` (a part number or the `id` of a row). */
export const partTotals = <T,>(bom: Bom<T>, item: string, options: PartTotalsOptions<T> = {}): BomTotals<T> => {
  const top = bom.items.get(item);
  if (!top) {
    return { rows: [], uncounted: [] };
  }
  const { done, uncounted, isClosed } = countParts(top, options);
  return toTotals(
    [...done].filter(([target]) => target !== top && (options.assemblies === true || isClosed(target))),
    uncounted,
  );
};

/** Products that use a part: how many of `code` (a part number or the `id` of a row) go into one of each product. Searches only the loaded data. */
export const productsUsing = <T,>(bom: Bom<T>, code: string): BomTotals<T> => {
  const start = findItems(bom, code);
  const { done, uncounted } = flow(start, 1, (item) => item.usedIn.map((line) => ({ item: line.parent, qty: line.qty })));
  return toTotals(
    [...done].filter(([target]) => target.isProduct && !start.includes(target)),
    uncounted,
  );
};

export type BomRollUp = {
  total: number;
  /** Part numbers without a value (or that of `item` itself if it is not in the data). If not empty, the total is incomplete. */
  missing: string[];
  /** Part numbers that could not be counted because of a loop. */
  uncounted: string[];
};

/**
 * Roll-up: multiplies the value of each bottom part (price, weight and so on) by its quantity and adds it all up for `units` of `item`.
 * `value` receives the row and the item of a part. Decimal text from a database ("12.50") is read too; null, undefined and unreadable values go to `missing`.
 */
export const rollUp = <T,>(
  bom: Bom<T>,
  item: string,
  value: (data: T | undefined, item: BomItem<T>) => number | string | null | undefined,
  options: Omit<PartTotalsOptions<T>, 'assemblies'> = {},
): BomRollUp => {
  const top = bom.items.get(item);
  if (!top) {
    return { total: 0, missing: [item], uncounted: [] };
  }
  const { done, uncounted, isClosed } = countParts(top, options);
  const missing = new Set<string>();
  let total = 0;
  for (const [part, { qty }] of done) {
    if (isClosed(part)) {
      const amount = toNumber(value(part.data, part));
      if (Number.isNaN(amount)) {
        missing.add(part.code);
      } else {
        total += amount * qty;
      }
    }
  }
  return { total: cleanNumber(total), missing: [...missing].sort(byText), uncounted: toTotals([], uncounted).uncounted };
};