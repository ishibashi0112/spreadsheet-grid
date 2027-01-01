// 比較: 2 つの展開結果を、同じ場所どうしで対にして違いを出します。
import { readRaw } from './read/fields';
import { createSiblingKeys } from './keys';
import type { BomField, BomListing, BomRow } from './types';

export type BomCompareKind = 'same' | 'changed' | 'added' | 'removed';
export type BomChange = {
  /** 違う項目。`code`(品番)・`qty`(員数)・`pos`(位置)・`totalQty`(累積数)か、`fields` に書いた名前。 */
  field: string;
  before: unknown;
  after: unknown;
};
export type BomCompareRow<A, B = A> = {
  /** 比較の結果の中での行のキー。 */
  key: string;
  parentKey: string | null;
  level: number;
  kind: BomCompareKind;
  before: BomRow<A> | undefined;
  after: BomRow<B> | undefined;
  /** この行の違い。`changed` のときだけ入ります。 */
  changes: BomChange[];
  /** この行より下にある違いの数。足した・消した組立は、その組立だけを 1 と数えます。 */
  changesBelow: number;
  /** どちらかの中身がこの一覧に入っていない(hasMore)ので、この行の下は比べていない。 */
  uncompared: boolean;
};
export type BomCompareSummary = {
  same: number;
  changed: number;
  /** 足した行の数。組立を足したときは、その組立だけを 1 と数えます。 */
  added: number;
  /** 消した行の数。数え方は `added` と同じ。 */
  removed: number;
  /** 違いの数。同じ組立の中の同じ違いは、その組立が何か所に出てきても 1 と数えます(実際に直した所の数)。 */
  distinct: number;
  /** 下を比べていない行の数。 */
  uncompared: number;
};
export type BomComparison<A, B = A> = {
  /** 前と後を 1 つに並べた行。前の並びの順で、足した行は、その前にあった行の近くに入ります。 */
  rows: BomCompareRow<A, B>[];
  summary: BomCompareSummary;
  /** すぐ下の中身が違う組立の品番。`affectedProducts` で、ほかの製品への影響を調べるのに使います。 */
  changedAssemblies: string[];
  /** 比べた一番上の品目の品番。 */
  tops: string[];
  /** 片方の一覧にしか無いので、比べなかった項目。 */
  skippedFields: string[];
  /** 元の一覧が途中で切れている。違いは信用できません。 */
  truncated: boolean;
};
export type CompareBomOptions<A, B = A> = {
  /** アプリの項目も比べます。違いに出す名前と、読む所(列の名前か関数)の組です。前と後で列が違うときは `{ before, after }` で分けます。 */
  fields?: Readonly<Record<string, BomField<A | B> | { before: BomField<A>; after: BomField<B> }>> | undefined;
  /** 累積数の違いも出すか。上の組立の員数が変わると、その下の行がすべて「変更」になります。既定は false。 */
  totalQty?: boolean | undefined;
  /** 旧品番(replaces)で、後継品を「品番違い」の 1 行にするか。false なら、消した行と足した行に分けます。既定は true。 */
  successors?: boolean | undefined;
};

type Pair<A, B> = { before: BomRow<A> | undefined; after: BomRow<B> | undefined };
type ReadValue<T> = (row: BomRow<T>) => unknown;
type FieldReader<A, B> = { name: string; before: ReadValue<A>; after: ReadValue<B> };

// 値が同じか。空(null・undefined・'')はどれも同じ、日付は時刻で、数と数の文字は書き方が同じなら同じとみなします。
const toComparable = (value: unknown): string => {
  if (value == null) {
    return '';
  }
  if (value instanceof Date) {
    return value.toJSON() ?? '';
  }
  // データベースの大きな整数(bigint)は、そのままでは JSON にできません。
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

// 同じ親の下の行を対にします。確かなものから順に: ① 品番と位置が同じ ② 品番が同じ(並びの順) ③ 旧品番でつながる後継品。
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
    // 前と後を入れ替えて比べても同じ対になるように、旧品番は両方の側で見ます。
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

// 並びは前の順です。足した行は、後の並びで 1 つ前にある対の後ろ(消した行があれば、その後ろ)に入れます。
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
 * 2 つの展開結果(`explode` の戻り値)を比べます。親の対が決まってから、その下の行どうしを対にするので、
 * 同じ品番が何か所に出てきても、同じ場所どうしで比べます。一番上の品目どうしは、品番が違っても対にします。
 * 前と後は、持ち方や列の違うデータでもかまいません。
 */
export const compareBom = <A, B = A>(before: BomListing<A>, after: BomListing<B>, options: CompareBomOptions<A, B> = {}): BomComparison<A, B> => {
  const { fields = {}, totalQty = false, successors = true } = options;
  const skippedFields: string[] = [];
  // 片方の表にしか無い項目を比べると全部の行が「変更」になるので、両方にある項目だけを比べます。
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

  // 同じ違いかを見分ける文字。違いが無ければ undefined です。累積数だけの違いは、上の組立の違いが伝わっただけなので数えません。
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

  // 足した・消した組立の中身。違いとして数えるのは一番上の行だけです。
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

  // 対になった行と、その下。違いの数を返します。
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