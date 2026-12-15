// 追加(1.21.0 / 詳細フィルター): 詳細フィルターの組み立ての画面(後から読むかたまり view/AdvancedFilterBuilder)を読んで描く
//   小さな部品です(機能 advancedFilter の AdvancedFilterSection。ツールパネルの「フィルター」のタブの中で描く。React 版の
//   view/AdvancedFilterSection.tsx と同じ)。読み終えるまでは何も描かず、読めなければ何も描きません(読み込みの失敗は lazyPopups が
//   console.error に出す)。
import { Show, untrack } from 'solid-js';
import { advancedFilterBuilderModule, createLazyModuleSignal } from './lazyPopups';
import type { AdvancedFilterBuilderProps } from './AdvancedFilterBuilder';

export type AdvancedFilterSectionProps = AdvancedFilterBuilderProps;

export function AdvancedFilterSection(props: AdvancedFilterSectionProps) {
  const views = createLazyModuleSignal(
    advancedFilterBuilderModule,
    { needed: () => true, prefetch: () => false },
    'advancedFilterBuilder',
  );
  return (
    <Show when={views()}>
      {(loaded) => {
        // 読み込んだ部品は変わらない(1 回読めば同じもの)ので、追わずに読む。
        const AdvancedFilterBuilder = untrack(loaded).AdvancedFilterBuilder;
        return <AdvancedFilterBuilder {...props} />;
      }}
    </Show>
  );
}