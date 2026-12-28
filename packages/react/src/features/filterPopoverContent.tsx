// 追加(/lazy の初回を軽くする 2026-12-28): フィルターのポップオーバーの中身の hook を包む部品です(features/filteringLate が使う)。
import { filteringFeature } from './filtering';
import type { FilterPopoverContentFeatureArgs, ReactGridFeatures } from './types';

const usePopoverContent = (filteringFeature as unknown as NonNullable<ReactGridFeatures['filtering']>).useFilterPopoverContent;

export function FilterPopoverContent<T extends object>(args: FilterPopoverContentFeatureArgs<T>) {
  return usePopoverContent<T>(args);
}