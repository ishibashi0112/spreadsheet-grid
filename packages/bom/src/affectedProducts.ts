// 比較で違いの出た組立を、ほかのどの製品が使っているかを調べます。
import type { BomComparison } from './compareBom';
import type { Bom, BomItem } from './types';

export type AffectedProduct<T> = {
  id: string;
  code: string;
  data: T | undefined;
  /** この製品に入っている、中身の変わった組立の品番。 */
  assemblies: string[];
};

/**
 * 中身の変わった組立を使っている、比べた品目のほかの製品を返します。`bom` には、調べたい製品がすべて入ったデータを渡します
 * (読み込んでいない製品は出ません)。
 */
export const affectedProducts = <T,>(bom: Bom<T>, comparison: Pick<BomComparison<unknown>, 'changedAssemblies' | 'tops'>): AffectedProduct<T>[] => {
  const products = new Map<BomItem<T>, AffectedProduct<T>>();
  for (const assembly of comparison.changedAssemblies) {
    // 一度見た品目はもうたどらないので、輪があっても止まります。
    const seen = new Set(bom.byCode.get(assembly));
    for (const item of seen) {
      if (item.isProduct && !comparison.tops.includes(item.code)) {
        const product = products.get(item) ?? { id: item.id, code: item.code, data: item.data, assemblies: [] };
        product.assemblies.push(assembly);
        products.set(item, product);
      }
      item.usedIn.forEach((line) => seen.add(line.parent));
    }
  }
  return [...products.values()].sort((a, b) => (a.code < b.code ? -1 : a.code > b.code ? 1 : 0));
};