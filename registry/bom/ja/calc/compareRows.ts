// 比較の画面の動き(見た目なし): 違いだけを残すことと、前・次の違いへ移ること。
import type { BomCompareRow } from './compareBom';

/**
 * 違いのある行と、そこまでの親だけを残します。足した・消した組立の中身と、下を比べていない行(`uncompared`)も残ります。
 */
export const changedRows = <A, B = A>(rows: readonly BomCompareRow<A, B>[]): BomCompareRow<A, B>[] => {
  const parents = new Set<string>();
  const kept: BomCompareRow<A, B>[] = [];
  // 親は必ず子より前にあるので、後ろから見れば 1 回で済みます。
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
  /** 上から数えて何番目の違いか(1 から)。全部の数は `summary` の `changed + added + removed` です。 */
  number: number;
};

/**
 * `from` の行の次(または前)にある違いを返します。端まで来たら反対の端へ戻り、`from` が無ければ端から探します。
 * 足した・消した組立の中身には止まらず、その組立だけに止まります。違いが無ければ `undefined` です。
 */
export const findChange = (
  rows: readonly BomCompareRow<unknown>[],
  from: string | null | undefined,
  direction: 'next' | 'previous' = 'next',
): BomChangePlace | undefined => {
  const inside = new Set<string | null>();
  const places: string[] = [];
  let passed = 0; // `from` の行より前にある違いの数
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
  // 次は、`from` 自身が違いならその後ろ。前は、`from` より前の最後。
  const index = direction === 'next' ? (at === undefined ? 0 : passed + (places[passed] === at ? 1 : 0)) : passed - 1;
  const wrapped = (index + places.length) % places.length;
  return { key: places[wrapped]!, number: wrapped + 1 };
};