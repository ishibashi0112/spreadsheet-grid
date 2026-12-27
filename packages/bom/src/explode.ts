// 正展開: 品目 1 つを、上から下へ展開します。
import { MAX_DEPTH } from './graph';
import { createSiblingKeys } from './keys';
import { cleanNumber } from './numbers';
import type { Bom, BomItem, BomLine, BomListing, BomRow } from './types';

/** 一覧の行の数の上限(既定)。輪や、同じ組立が何重にも入れ子になったデータで、行が際限なく増えるのを止めます。 */
export const DEFAULT_MAX_ROWS = 200_000;

export type ExplodeOptions<T> = {
  /** 何段下まで開くか。1 ならすぐ下だけ。書かなければ一番下まで。 */
  depth?: number | undefined;
  /** 何台分か。累積数に掛けます。既定は 1。 */
  units?: number | undefined;
  /** true を返した品目は、中を開きません(支給品・購入ユニットなど)。始めの品目には使いません。 */
  stopAt?: ((item: BomItem<T>) => boolean) | undefined;
  /** 行の数の上限。既定は 200,000。 */
  maxRows?: number | undefined;
};

/**
 * 正展開します。`item` は品番か、行の `id` です。製品だけでなく、途中の組立から始められます(その品目が階層 0・累積数 1)。
 * 知らない品番なら、行の無い一覧を返します。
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