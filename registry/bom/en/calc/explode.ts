// Explosion: opens one item from the top down.
import { MAX_DEPTH } from './graph';
import { createSiblingKeys } from './keys';
import { cleanNumber } from './numbers';
import type { Bom, BomItem, BomLine, BomListing, BomRow } from './types';

/** Default limit on the number of rows. It keeps loops and deeply nested assemblies from producing rows without end. */
export const DEFAULT_MAX_ROWS = 200_000;

export type ExplodeOptions<T> = {
  /** How many levels to open. 1 opens only the direct contents. Leave it out to go all the way down. */
  depth?: number | undefined;
  /** Number of units. Multiplies the total quantities. Default: 1. */
  units?: number | undefined;
  /** Items for which this returns true stay closed (supplied parts, purchased units). Not applied to the starting item. */
  stopAt?: ((item: BomItem<T>) => boolean) | undefined;
  /** Limit on the number of rows. Default: 200,000. */
  maxRows?: number | undefined;
};

/**
 * Explodes `item`, a part number or the `id` of a row. You can start from any assembly, not only a product (that item becomes level 0 with a total of 1).
 * An unknown part number gives a list without rows.
 */
export const explode = <T,>(bom: Bom<T>, item: string, options: ExplodeOptions<T> = {}): BomListing<T> => {
  const { depth = Infinity, units = 1, stopAt, maxRows = DEFAULT_MAX_ROWS } = options;
  const rows: BomRow<T>[] = [];
  const trail = new Set<BomItem<T>>();
  let truncated = false;
  let loops = 0;

  const go = (target: BomItem<T>, line: BomLine<T> | undefined, above: BomRow<T> | undefined, key: string) => {
    if (rows.length >= maxRows) {
      truncated = true;
      return;
    }
    const level = above ? above.level + 1 : 0;
    const qty = line?.qty ?? 1;
    const loop = trail.has(target);
    const contents = line?.contents ?? target.lines;
    const isDeep = level >= MAX_DEPTH;
    const isOpen = !loop && contents.length > 0 && level < depth && !isDeep && !(above && stopAt?.(target));
    const row: BomRow<T> = {
      key,
      parentKey: above?.key ?? null,
      id: target.id,
      level,
      code: target.code,
      parent: above?.code ?? null,
      qty,
      totalQty: cleanNumber((above?.totalQty ?? units) * qty),
      pos: line?.pos,
      replaces: line?.replaces,
      data: line ? line.data : target.data,
      places: 1,
      hasChildren: isOpen,
      hasMore: !isOpen && !loop && (contents.length > 0 || target.hasMore),
      loop,
    };
    rows.push(row);
    if (loop) {
      loops += 1;
    }
    if (isDeep && contents.length > 0) {
      truncated = true;
    }
    if (!isOpen) {
      return;
    }
    trail.add(target);
    const keyOf = createSiblingKeys(key);
    for (const inside of contents) {
      go(inside.child, inside, row, keyOf(inside.child.code));
    }
    trail.delete(target);
  };

  const start = bom.items.get(item);
  if (start) {
    go(start, undefined, undefined, createSiblingKeys(null)(start.code));
  }
  return { rows, truncated, loops };
};