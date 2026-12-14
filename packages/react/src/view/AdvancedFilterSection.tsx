// 追加(1.21.0 / 詳細フィルター): 詳細フィルターの組み立ての画面(後から読むかたまり view/AdvancedFilterBuilder)を読んで描く
//   小さな部品です(機能 advancedFilter の AdvancedFilterSection。ツールパネルの「フィルター」のタブの中で描く)。読み終えるまでは
//   何も描かず、読めなければ何も描きません(読み込みの失敗は lazyPopups が console.error に出す)。
import { advancedFilterBuilderModule, useLazyModule } from './lazyPopups';
import type { AdvancedFilterBuilderProps } from './AdvancedFilterBuilder';

export type AdvancedFilterSectionProps = AdvancedFilterBuilderProps;

export function AdvancedFilterSection(props: AdvancedFilterSectionProps) {
  const views = useLazyModule(advancedFilterBuilderModule, { needed: true, prefetch: false });
  if (views === null) {
    return null;
  }
  const { AdvancedFilterBuilder } = views;
  return <AdvancedFilterBuilder {...props} />;
}