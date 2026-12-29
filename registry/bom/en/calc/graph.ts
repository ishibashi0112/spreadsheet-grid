// Builds the loaded lines or trees into linked items and lines (Bom).
import { failRead, type BomIssue } from './issues';
import type { Bom, BomItem, BomLine } from './types';

// Limit on the number of levels. Real structures have a few dozen at most, so more than this means a wrong column (such as row numbers read as levels).
export const MAX_DEPTH = 1000;

/** Values read from one line: one item in one place. */
export type Entry<T> = {
  code: string;
  qty: number;
  pos: string | undefined;
  replaces: string | undefined;
  hasMore: boolean;
  data: T | undefined;
};
/** The line used when a level without a row is filled in. */
export const bareEntry = (code: string): Entry<never> => ({ code, qty: 1, pos: undefined, replaces: undefined, hasMore: false, data: undefined });
/** A tree built from an exploded list or nested data. */
export type TreeNode<T> = Entry<T> & { children: TreeNode<T>[]; /** Row number in your data (from 0). Undefined for levels that were filled in. */ row?: number | undefined };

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
    // An item whose contents are in the data has them, even if a row says "there is more below".
    item.hasMore = item.hasMore && item.lines.length === 0;
    item.isProduct = item.isProduct || item.usedIn.length === 0;
    if (item.isProduct) {
      products.push(item);
    }
  }
  return { items, byCode, products, notices };
};

// Builds from trees. Same part number and same contents become one item (so where-used and totals count them as one assembly); different contents get another id.
//   The row of each place (data) is kept in the line of that place (contents). Explosion follows contents, so it returns the rows you passed.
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
      // From the second id on, a number is added after a separator that part numbers never contain (U+001E).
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