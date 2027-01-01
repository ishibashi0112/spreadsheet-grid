// Comparison: pairs the same places of two explosions and lists the differences.
import { readRaw } from './read/fields';
import { createSiblingKeys } from './keys';
import type { BomField, BomListing, BomRow } from './types';

export type BomCompareKind = 'same' | 'changed' | 'added' | 'removed';
export type BomChange = {
  /** What differs: `code` (part number), `qty`, `pos` (position), `totalQty`, or a name given in `fields`. */
  field: string;
  before: unknown;
  after: unknown;
};
export type BomCompareRow<A, B = A> = {
  /** Key of the row within the comparison. */
  key: string;
  parentKey: string | null;
  level: number;
  kind: BomCompareKind;
  before: BomRow<A> | undefined;
  after: BomRow<B> | undefined;
  /** The differences of this row. Filled only for `changed`. */
  changes: BomChange[];
  /** Number of differences below this row. An added or removed assembly counts as 1 in total. */
  changesBelow: number;
  /** The contents on one side are not in the list (hasMore), so nothing below this row was compared. */
  uncompared: boolean;
};
export type BomCompareSummary = {
  same: number;
  changed: number;
  /** Number of added rows. An added assembly counts as 1 in total. */
  added: number;
  /** Number of removed rows, counted like `added`. */
  removed: number;
  /** Number of differences. The same difference in the same assembly counts as 1 no matter how many places use it (the number of actual edits). */
  distinct: number;
  /** Number of rows whose contents were not compared. */
  uncompared: number;
};
export type BomComparison<A, B = A> = {
  /** Before and after in one list. It follows the order of before; added rows come near the row they followed. */
  rows: BomCompareRow<A, B>[];
  summary: BomCompareSummary;
  /** Part numbers of assemblies whose direct contents differ. Pass them to `affectedProducts` to see the effect on other products. */
  changedAssemblies: string[];
  /** Part number of the top item that was compared. */
  tops: string[];
  /** Fields that only one side has, so they were not compared. */
  skippedFields: string[];
  /** One of the lists was cut off. Do not rely on the differences. */
  truncated: boolean;
};
export type CompareBomOptions<A, B = A> = {
  /** Also compare your own fields: the name shown in the differences and where to read it (a column name or a function). Use `{ before, after }` when the two sides differ. */
  fields?: Readonly<Record<string, BomField<A | B> | { before: BomField<A>; after: BomField<B> }>> | undefined;
  /** Also report differences in the total quantity. A changed quantity high up then marks every row below as changed. Default: false. */
  totalQty?: boolean | undefined;
  /** Use the replaced part number (replaces) to show a successor part as one row. With false it becomes one removed and one added row. Default: true. */
  successors?: boolean | undefined;
};

type Pair<A, B> = { before: BomRow<A> | undefined; after: BomRow<B> | undefined };
type ReadValue<T> = (row: BomRow<T>) => unknown;
type FieldReader<A, B> = { name: string; before: ReadValue<A>; after: ReadValue<B> };

// Whether two values are equal. Empty values (null, undefined, '') are all the same, dates compare by time, and a number equals the same number as text.
const toComparable = (value: unknown): string => {
  if (value == null) {
    return '';
  }
  if (value instanceof Date) {
    return value.toJSON() ?? '';
  }
  // Large database integers (bigint) cannot go into JSON as they are.
  return typeof value === 'object' ? JSON.stringify(value, (_, inner: unknown) => (typeof inner === 'bigint' ? String(inner) : inner)) : String(value).trim();
};
const readData = <T,>(field: BomField<T>): ReadValue<T> => (row) => (row.data === undefined ? undefined : readRaw(field, row.data));

const childrenByKey = <T,>(rows: readonly BomRow<T>[]): Map<string | null, BomRow<T>[]> => {
  const children = new Map<string | null, BomRow<T>[]>();
  for (const row of rows) {
    const siblings = children.get(row.parentKey);
    if (siblings) {
      siblings.push(row);
    } else {
      children.set(row.parentKey, [row]);
    }
  }
  return children;
};

// Pairs the rows under one parent, surest first: (1) same part number and position, (2) same part number, in order, (3) a successor linked by the replaced part number.
const pairSiblings = <A, B>(before: readonly BomRow<A>[], after: readonly BomRow<B>[], successors: boolean): Map<BomRow<A>, BomRow<B>> => {
  const pairs = new Map<BomRow<A>, BomRow<B>>();
  const left = new Set(after);
  const match = (keyOfBefore: (row: BomRow<A>) => string | undefined, keyOfAfter: (row: BomRow<B>) => string | undefined) => {
    const waiting = new Map<string, BomRow<B>[]>();
    for (const row of left) {
      const key = keyOfAfter(row);
      if (key !== undefined) {
        const same = waiting.get(key);
        if (same) {
          same.push(row);
        } else {
          waiting.set(key, [row]);
        }
      }
    }
    for (const row of before) {
      const key = pairs.has(row) ? undefined : keyOfBefore(row);
      const found = key === undefined ? undefined : waiting.get(key)?.shift();
      if (found) {
        pairs.set(row, found);
        left.delete(found);
      }
    }
  };
  const placed = (code: string | undefined, pos: string | undefined) =>
    code === undefined || pos === undefined ? undefined : JSON.stringify([code, pos]);
  match(
    (row) => placed(row.code, row.pos),
    (row) => placed(row.code, row.pos),
  );
  match(
    (row) => row.code,
    (row) => row.code,
  );
  if (successors) {
    // Look at the replaced part number on both sides, so that swapping before and after gives the same pairs.
    match(
      (row) => placed(row.code, row.pos),
      (row) => placed(row.replaces, row.pos),
    );
    match(
      (row) => row.code,
      (row) => row.replaces,
    );
    match(
      (row) => placed(row.replaces, row.pos),
      (row) => placed(row.code, row.pos),
    );
    match(
      (row) => row.replaces,
      (row) => row.code,
    );
  }
  return pairs;
};

// The order follows before. An added row goes after the pair that precedes it in after (and after any removed rows there).
const alignSiblings = <A, B>(before: readonly BomRow<A>[], after: readonly BomRow<B>[], pairs: Map<BomRow<A>, BomRow<B>>): Pair<A, B>[] => {
  const paired = new Set(pairs.values());
  const addedAfter = new Map<BomRow<B> | undefined, BomRow<B>[]>();
  let previous: BomRow<B> | undefined;
  for (const row of after) {
    if (paired.has(row)) {
      previous = row;
    } else {
      const added = addedAfter.get(previous);
      if (added) {
        added.push(row);
      } else {
        addedAfter.set(previous, [row]);
      }
    }
  }
  const aligned: Pair<A, B>[] = [];
  let waiting = addedAfter.get(undefined) ?? [];
  const flush = () => {
    aligned.push(...waiting.map((row) => ({ before: undefined, after: row })));
    waiting = [];
  };
  for (const row of before) {
    const other = pairs.get(row);
    if (other) {
      flush();
      waiting = addedAfter.get(other) ?? [];
    }
    aligned.push({ before: row, after: other });
  }
  flush();
  return aligned;
};

/**
 * Compares two explosions (the results of `explode`). Rows are paired only under parents that are already paired, so a part that
 * appears in many places is compared place by place. The two top items are always paired, even with different part numbers.
 * The two sides may come from data with different shapes and columns.
 */
export const compareBom = <A, B = A>(before: BomListing<A>, after: BomListing<B>, options: CompareBomOptions<A, B> = {}): BomComparison<A, B> => {
  const { fields = {}, totalQty = false, successors = true } = options;
  const skippedFields: string[] = [];
  // A field that only one table has would mark every row as changed, so only fields found on both sides are compared.
  const readPos: ReadValue<unknown> = (row) => row.pos;
  const readers = [
    { name: 'pos', before: readPos, after: readPos },
    ...Object.entries(fields).map(([name, field]): FieldReader<A, B> => {
      const sides = typeof field === 'object' ? field : { before: field as BomField<A>, after: field as BomField<B> };
      return { name, before: readData(sides.before), after: readData(sides.after) };
    }),
  ].filter(({ name, before: readOld, after: readNew }) => {
    const inBefore = before.rows.some((row) => readOld(row) !== undefined);
    const inAfter = after.rows.some((row) => readNew(row) !== undefined);
    if (inBefore !== inAfter) {
      skippedFields.push(name);
    }
    return inBefore && inAfter;
  });

  const changesOf = (old: BomRow<A>, now: BomRow<B>): BomChange[] => {
    const changes: BomChange[] = [];
    if (old.code !== now.code) {
      changes.push({ field: 'code', before: old.code, after: now.code });
    }
    if (old.qty !== now.qty) {
      changes.push({ field: 'qty', before: old.qty, after: now.qty });
    }
    if (totalQty && old.totalQty !== now.totalQty) {
      changes.push({ field: 'totalQty', before: old.totalQty, after: now.totalQty });
    }
    for (const reader of readers) {
      const [was, is] = [reader.before(old), reader.after(now)];
      if (toComparable(was) !== toComparable(is)) {
        changes.push({ field: reader.name, before: was, after: is });
      }
    }
    return changes;
  };

  // Text that identifies a difference, or undefined for none. A total that differs only passes on a change made higher up, so it is not counted.
  const signatureOf = (changes: readonly BomChange[]): string | undefined => {
    const own = changes.filter(({ field }) => field !== 'totalQty').map((change) => [change.field, toComparable(change.before), toComparable(change.after)]);
    return own.length > 0 ? JSON.stringify(own) : undefined;
  };

  const oldChildren = childrenByKey(before.rows);
  const newChildren = childrenByKey(after.rows);
  const rows: BomCompareRow<A, B>[] = [];
  const summary: BomCompareSummary = { same: 0, changed: 0, added: 0, removed: 0, distinct: 0, uncompared: 0 };
  const changedAssemblies = new Set<string>();
  const distinct = new Set<string>();
  const isUnknown = (row: BomRow<unknown>) => row.loop || (row.hasMore && !row.hasChildren);

  // The contents of an added or removed assembly. Only its top row counts as a difference.
  const list = ({ before: old, after: now }: Pair<A, B>, above: BomCompareRow<A, B> | undefined, key: string): 'added' | 'removed' => {
    const kind = now ? 'added' : 'removed';
    const result: BomCompareRow<A, B> = {
      key,
      parentKey: above?.key ?? null,
      level: (above?.level ?? -1) + 1,
      kind,
      before: old,
      after: now,
      changes: [],
      changesBelow: 0,
      uncompared: false,
    };
    rows.push(result);
    const keyOf = createSiblingKeys(key);
    for (const child of (old && oldChildren.get(old.key)) ?? []) {
      list({ before: child, after: undefined }, result, keyOf(child.code));
    }
    for (const child of (now && newChildren.get(now.key)) ?? []) {
      list({ before: undefined, after: child }, result, keyOf(child.code));
    }
    return kind;
  };

  // A paired row and everything below it. Returns the number of differences.
  const compare = (old: BomRow<A>, now: BomRow<B>, above: BomCompareRow<A, B> | undefined, key: string): BomCompareRow<A, B> => {
    const changes = changesOf(old, now);
    const kind = changes.length > 0 ? 'changed' : 'same';
    const uncompared = isUnknown(old) !== isUnknown(now) || (isUnknown(old) && !old.loop);
    const result: BomCompareRow<A, B> = {
      key,
      parentKey: above?.key ?? null,
      level: (above?.level ?? -1) + 1,
      kind,
      before: old,
      after: now,
      changes,
      changesBelow: 0,
      uncompared,
    };
    rows.push(result);
    summary[kind] += 1;
    if (uncompared) {
      summary.uncompared += 1;
      return result;
    }
    const inBefore = oldChildren.get(old.key) ?? [];
    const inAfter = newChildren.get(now.key) ?? [];
    const keyOf = createSiblingKeys(key);
    let isChanged = false;
    for (const pair of alignSiblings(inBefore, inAfter, pairSiblings(inBefore, inAfter, successors))) {
      const childKey = keyOf((pair.before ?? pair.after)!.code);
      let own: string | undefined;
      if (pair.before && pair.after) {
        const child = compare(pair.before, pair.after, result, childKey);
        result.changesBelow += child.changesBelow + (child.kind === 'changed' ? 1 : 0);
        own = signatureOf(child.changes);
      } else {
        const kindBelow = list(pair, result, childKey);
        summary[kindBelow] += 1;
        result.changesBelow += 1;
        own = kindBelow;
      }
      if (own !== undefined) {
        isChanged = true;
        distinct.add(JSON.stringify([old.code, now.code, childKey.slice(key.length), own]));
      }
    }
    if (isChanged && old.code === now.code) {
      changedAssemblies.add(now.code);
    }
    return result;
  };

  const oldTops = oldChildren.get(null) ?? [];
  const newTops = newChildren.get(null) ?? [];
  const [oldTop, newTop] = [oldTops[0], newTops[0]];
  const topKey = createSiblingKeys(null);
  if (oldTop && newTop) {
    const own = signatureOf(compare(oldTop, newTop, undefined, topKey(oldTop.code)).changes);
    if (own !== undefined) {
      distinct.add(own);
    }
  } else if (oldTop ?? newTop) {
    const kind = list({ before: oldTop, after: newTop }, undefined, topKey((oldTop ?? newTop)!.code));
    summary[kind] += 1;
    distinct.add(kind);
  }
  summary.distinct = distinct.size;
  return {
    rows,
    summary,
    changedAssemblies: [...changedAssemblies],
    tops: [...new Set([oldTop, newTop].flatMap((top) => (top ? [top.code] : [])))],
    skippedFields,
    truncated: before.truncated || after.truncated,
  };
};