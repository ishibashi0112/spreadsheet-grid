// 読み込んだ明細・木を「品目と明細のつながり」(Bom)に組みます。
import { failRead, type BomIssue } from './issues';
import type { Bom, BomItem, BomLine } from './types';

// 階層の段数の上限です。実際の構成は深くても数十段なので、超えたら列の取り違え(行番号を階層として読んだ等)とみなします。
export const MAX_DEPTH = 1000;

/** 明細 1 行から読んだ値(品目 1 つの、ある場所での情報)。 */
export type Entry<T> = {
  code: string;
  qty: number;
  pos: string | undefined;
  replaces: string | undefined;
  hasMore: boolean;
  data: T | undefined;
};
/** 行の無い階層を補うときの明細。 */
export const bareEntry = (code: string): Entry<never> => ({ code, qty: 1, pos: undefined, replaces: undefined, hasMore: false, data: undefined });
/** 展開済みの一覧・入れ子から組んだ木。 */
export type TreeNode<T> = Entry<T> & { children: TreeNode<T>[]; /** 渡したデータの何行目か(0 から)。補った階層は undefined。 */ row?: number | undefined };

export type MutableLine<T> = { -readonly [K in keyof BomLine<T>]: BomLine<T>[K] };
export type MutableItem<T> = Omit<{ -readonly [K in keyof BomItem<T>]: BomItem<T>[K] }, 'lines' | 'usedIn'> & {
  lines: BomLine<T>[];
  usedIn: BomLine<T>[];
};

export const makeItem = <T,>(id: string, code: string, data: T | undefined): MutableItem<T> => ({
  id,
  code,
  data,
  lines: [],
  usedIn: [],
  isProduct: false,
  hasMore: false,
});

export const finishBom = <T,>(items: Map<string, MutableItem<T>>, notices: readonly BomIssue[]): Bom<T> => {
  const byCode = new Map<string, BomItem<T>[]>();
  const products: BomItem<T>[] = [];
  for (const item of items.values()) {
    const same = byCode.get(item.code);
    if (same) {
      same.push(item);
    } else {
      byCode.set(item.code, [item]);
    }
    // 中身の明細が入っている品目は「この先に中身がある」印が付いていても、もう中身を持っています。
    item.hasMore = item.hasMore && item.lines.length === 0;
    item.isProduct = item.isProduct || item.usedIn.length === 0;
    if (item.isProduct) {
      products.push(item);
    }
  }
  return { items, byCode, products, notices };
};

// 木から組みます。同じ品番で中身も同じなら 1 つの品目にまとめ(逆展開と合計で同じ組立として数えるため)、中身が違えば別の id にします。
//   場所ごとの行(data)は捨てずに、その場所の明細(contents)に残します。正展開は contents をたどるので、渡した行がそのまま返ります。
export const buildFromTree = <T,>(roots: readonly TreeNode<T>[], notices: readonly BomIssue[]): Bom<T> => {
  const items = new Map<string, MutableItem<T>>();
  const known = new Map<string, MutableItem<T>>();
  const kinds = new Map<string, number>();

  const read = (node: TreeNode<T>, depth: number): { item: MutableItem<T>; lines: MutableLine<T>[] } => {
    if (depth > MAX_DEPTH) {
      failRead('too-deep', { row: node.row, values: [MAX_DEPTH] });
    }
    const inside = node.children.map((child) => {
      const { item, lines } = read(child, depth + 1);
      return { child: item, qty: child.qty, pos: child.pos, replaces: child.replaces, data: child.data, contents: lines };
    });
    const parts = inside.map((line) => JSON.stringify([line.child.id, line.qty, line.pos ?? '', line.replaces ?? '']));
    const signature = JSON.stringify([node.code, node.hasMore, ...parts.sort()]);
    const seen = known.get(signature);
    let item = seen;
    if (!item) {
      const nth = (kinds.get(node.code) ?? 0) + 1;
      kinds.set(node.code, nth);
      // 2 つ目からの id は、品番に使われない区切り(U+001E)を挟んで番号を付けます。
      item = makeItem(nth === 1 ? node.code : `${node.code}\u001e${nth}`, node.code, node.data);
      item.hasMore = node.hasMore;
      items.set(item.id, item);
      known.set(signature, item);
    }
    const owner = item;
    const lines = inside.map((line): MutableLine<T> => ({ parent: owner, ...line }));
    if (!seen) {
      owner.lines = lines;
      for (const line of lines) {
        (line.child as MutableItem<T>).usedIn.push(line);
      }
    }
    return { item: owner, lines };
  };
  for (const root of roots) {
    read(root, 0).item.isProduct = true;
  }
  return finishBom(items, notices);
};