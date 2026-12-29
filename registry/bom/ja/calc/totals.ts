// 行を展開せずに数えるもの: 部品ごとの合計・使っている製品・単価や重さの積み上げ。
//   つながりの順に 1 回だけ数を足していくので、同じ組立が何千か所にあっても、明細の数だけの手間で済みます。
import { cleanNumber, toNumber } from './numbers';
import type { Bom, BomItem } from './types';
import { findItems } from './whereUsed';

export type BomTotal<T> = {
  id: string;
  code: string;
  /** `partTotals` では始めの品目に全部で何個入るか。`productsUsing` では、この製品 1 つに、探した部品が何個入るか。 */
  totalQty: number;
  /** 展開したときに何か所に出るか。 */
  places: number;
  data: T | undefined;
  /** 中身のある組立か。 */
  isAssembly: boolean;
  /** 中身があるのに、読んだデータには入っていない(部品として数えています)。 */
  hasMore: boolean;
};
export type BomTotals<T> = {
  /** 品番の順。 */
  rows: BomTotal<T>[];
  /** 親子が輪になっていて、数えられなかった品番。空でなければ、合計は足りていません。 */
  uncounted: string[];
};
export type PartTotalsOptions<T> = {
  /** 何台分か。既定は 1。 */
  units?: number | undefined;
  /** 途中の組立も数えるか。既定は一番下の部品だけ。 */
  assemblies?: boolean | undefined;
  /** true を返した品目は中を数えず、その品目を 1 つの部品として数えます。 */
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
  // 自分に入ってくる数がすべてそろった品目から、先へ流します。輪の中の品目は、いつまでもそろいません。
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

/** 部品ごとの合計。`item`(品番か行の `id`)を `units` 個作るのに、どの部品が全部で何個要るか。 */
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

/** 使っている製品の一覧。`code`(品番か行の `id`)が、どの製品に 1 つあたり何個入るか。読み込んだデータの中だけを探します。 */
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
  /** 値の無かった部品の品番(`item` がデータに無いときは、その品番)。空でなければ、合計は足りていません。 */
  missing: string[];
  /** 親子が輪になっていて、数えられなかった品番。 */
  uncounted: string[];
};

/**
 * 積み上げ。一番下の部品の値(単価・重さなど)に数を掛けて、`item` を `units` 個作る分まで足します。
 * `value` は部品の行と品目を受け取って値を返します。データベースの小数の文字("12.50")も読み、null・undefined・読めない値は `missing` に入れます。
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