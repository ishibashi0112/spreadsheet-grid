// 逆展開: 部品 1 つから、使っている組立を下から上へたどります。
import { DEFAULT_MAX_ROWS } from './explode';
import { MAX_DEPTH } from './graph';
import { createSiblingKeys } from './keys';
import { cleanNumber } from './numbers';
import type { Bom, BomItem, BomListing, BomRow } from './types';

export type WhereUsedOptions = {
  /** 何段上までたどるか。1 なら、すぐ上の組立だけ。書かなければ製品まで。 */
  depth?: number | undefined;
  /** 行の数の上限。既定は 200,000。 */
  maxRows?: number | undefined;
};

type Use<T> = { item: BomItem<T>; qty: number; places: number };

/** 品番か id から品目を引きます。品番なら、中身の違う同じ品番もすべて対象にします。 */
export const findItems = <T,>(bom: Bom<T>, code: string): readonly BomItem<T>[] => {
  const item = bom.items.get(code);
  return bom.byCode.get(code) ?? (item ? [item] : []);
};

/**
 * 逆展開します。`code` は品番か、行の `id` です。行の形は正展開と同じで、下の行ほど上の組立・製品になります。
 * 読み込んだデータの中だけを探します。同じ組立の中に何行あっても 1 行にまとめ、員数は足します。
 */
export const whereUsed = <T,>(bom: Bom<T>, code: string, options: WhereUsedOptions = {}): BomListing<T> => {
  const { depth = Infinity, maxRows = DEFAULT_MAX_ROWS } = options;
  const rows: BomRow<T>[] = [];
  const trail = new Set<BomItem<T>>();
  let truncated = false;
  let loops = 0;

  const usesOf = (targets: readonly BomItem<T>[]): Use<T>[] => {
    const uses = new Map<BomItem<T>, Use<T>>();
    for (const target of targets) {
      for (const { parent, qty } of target.usedIn) {
        const use = uses.get(parent);
        if (use) {
          use.qty = cleanNumber(use.qty + qty);
          use.places += 1;
        } else {
          uses.set(parent, { item: parent, qty, places: 1 });
        }
      }
    }
    return [...uses.values()];
  };

  const go = (targets: readonly BomItem<T>[], qty: number, places: number, above: BomRow<T> | undefined, key: string) => {
    if (rows.length >= maxRows) {
      truncated = true;
      return;
    }
    const target = targets[0]!;
    const level = above ? above.level + 1 : 0;
    const loop = trail.has(target);
    const uses = loop ? [] : usesOf(targets);
    const isDeep = level >= MAX_DEPTH;
    const isOpen = uses.length > 0 && level < depth && !isDeep;
    const row: BomRow<T> = {
      key,
      parentKey: above?.key ?? null,
      id: target.id,
      level,
      code: target.code,
      parent: above?.code ?? null,
      qty,
      totalQty: cleanNumber((above?.totalQty ?? 1) * qty),
      data: target.data,
      places,
      hasChildren: isOpen,
      hasMore: !isOpen && uses.length > 0,
      loop,
    };
    rows.push(row);
    if (loop) {
      loops += 1;
    }
    if (isDeep && uses.length > 0) {
      truncated = true;
    }
    if (!isOpen) {
      return;
    }
    targets.forEach((item) => trail.add(item));
    const keyOf = createSiblingKeys(key);
    for (const use of uses) {
      go([use.item], use.qty, use.places, row, keyOf(use.item.code));
    }
    targets.forEach((item) => trail.delete(item));
  };

  const start = findItems(bom, code);
  if (start.length > 0) {
    go(start, 1, 1, undefined, createSiblingKeys(null)(start[0]!.code));
  }
  return { rows, truncated, loops };
};