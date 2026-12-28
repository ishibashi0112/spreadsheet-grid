// 追加(/lazy の初回を軽くする 2026-12-28): /lazy が後から読むフィルターの部品です。中身は全部入りと同じで、ポップオーバーの
//   中身の hook だけを部品(FilterPopoverContent)に包みます。シェルが呼ぶ hook の数を、届くまでの器(features/lazyHosts。何も描かない)と
//   同じ 0 個にするためです(全部入りと /lite は今までどおりシェルの中で hook を呼ぶ)。
import { filteringFeature } from './filtering';
import { FilterPopoverContent } from './filterPopoverContent';
import type { FilterPopoverContentFeatureArgs, GridFeature, GridFeatureParts, ReactGridFeatures } from './types';

const parts = filteringFeature as unknown as NonNullable<ReactGridFeatures['filtering']>;
export const filteringLateFeature = {
  ...parts,
  useFilterPopoverContent: <T extends object,>(args: FilterPopoverContentFeatureArgs<T>) => <FilterPopoverContent {...args} />,
} satisfies GridFeatureParts<'filtering'> as unknown as GridFeature<'filtering'>;