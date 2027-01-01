// Finds which other products use the assemblies that differed in a comparison.
import type { BomComparison } from './compareBom';
import type { Bom, BomItem } from './types';

export type AffectedProduct<T> = {
  id: string;
  code: string;
  data: T | undefined;
  /** Part numbers of the changed assemblies contained in this product. */
  assemblies: string[];
};

/**
 * Returns the products, other than the compared item, that use an assembly whose contents changed. Pass a `bom` that holds
 * every product you want to check (products you did not load do not appear).
 */
export const affectedProducts = <T,>(bom: Bom<T>, comparison: Pick<BomComparison<unknown>, 'changedAssemblies' | 'tops'>): AffectedProduct<T>[] => {
  const products = new Map<BomItem<T>, AffectedProduct<T>>();
  for (const assembly of comparison.changedAssemblies) {
    // An item already visited is not followed again, so loops end as well.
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