'use client';

// ドキュメントのページ(MDX)に埋め込むデモの一覧。components/mdx.tsx がまとめて MDX へ渡す。
// デモはここから next/dynamic で読む: components/mdx.tsx で直接 import すると、どのページもすべてのデモとグリッドの JS を
// 読んでしまうため(表の無いページでも最初の JS が 672KB あった。2026-12-25)。ページは使うデモの分だけを読む。
// - サーバーでも描く(`ssr: false` にしない)ので、最初の HTML に表が入り、読む JS もページの HTML で先に知らせる。
// - `loading` は付けない: 付けると、ほかのページから移ったときに「読み込み中」が挟まってページの高さが動く。付けなければ、
//   デモを読み終えるまで前のページを見せたまま待つ。
// デモを足すときはここへ 1 行足す(import() は next/dynamic の呼び出しの中に直接書く。関数に包むと先に知らせる JS に入らない)。
import dynamic from 'next/dynamic';

export const BasicGridDemo = dynamic(() => import('./basic-grid-demo').then((m) => m.BasicGridDemo));
export const EditingDemo = dynamic(() => import('./editing-demo').then((m) => m.EditingDemo));
export const FilterSortDemo = dynamic(() => import('./filter-sort-demo').then((m) => m.FilterSortDemo));
export const LargeDataDemo = dynamic(() => import('./large-data-demo').then((m) => m.LargeDataDemo));
export const GroupingDemo = dynamic(() => import('./grouping-demo').then((m) => m.GroupingDemo));
export const ThemingDemo = dynamic(() => import('./theming-demo').then((m) => m.ThemingDemo));
export const ExportDemo = dynamic(() => import('./export-demo').then((m) => m.ExportDemo));
export const SSRMDemo = dynamic(() => import('./ssrm-demo').then((m) => m.SSRMDemo));
export const CustomCellsDemo = dynamic(() => import('./custom-cells-demo').then((m) => m.CustomCellsDemo));
export const CustomBarsDemo = dynamic(() => import('./custom-bars-demo').then((m) => m.CustomBarsDemo));
export const CustomEditorDemo = dynamic(() => import('./custom-editor-demo').then((m) => m.CustomEditorDemo));
export const ContextMenuDemo = dynamic(() => import('./context-menu-demo').then((m) => m.ContextMenuDemo));
export const DialogDemo = dynamic(() => import('./dialog-demo').then((m) => m.DialogDemo));
export const ObjectValuesDemo = dynamic(() => import('./object-values-demo').then((m) => m.ObjectValuesDemo));
export const ValueLabelsDemo = dynamic(() => import('./value-labels-demo').then((m) => m.ValueLabelsDemo));
export const ScrollHintDemo = dynamic(() => import('./scroll-hint-demo').then((m) => m.ScrollHintDemo));
export const DetailRowDemo = dynamic(() => import('./detail-row-demo').then((m) => m.DetailRowDemo));
export const RowDragDemo = dynamic(() => import('./row-drag-demo').then((m) => m.RowDragDemo));
export const ColumnDragDemo = dynamic(() => import('./column-drag-demo').then((m) => m.ColumnDragDemo));
export const ColumnGroupsDemo = dynamic(() => import('./column-groups-demo').then((m) => m.ColumnGroupsDemo));
export const HeaderAlignDemo = dynamic(() => import('./header-align-demo').then((m) => m.HeaderAlignDemo));
export const LabelRowDemo = dynamic(() => import('./label-row-demo').then((m) => m.LabelRowDemo));
export const TotalRowDemo = dynamic(() => import('./total-row-demo').then((m) => m.TotalRowDemo));
export const PinnedRowsDemo = dynamic(() => import('./pinned-rows-demo').then((m) => m.PinnedRowsDemo));
export const PaginationDemo = dynamic(() => import('./pagination-demo').then((m) => m.PaginationDemo));
export const CellSpanDemo = dynamic(() => import('./cell-span-demo').then((m) => m.CellSpanDemo));
export const StandardContextMenuDemo = dynamic(() => import('./standard-context-menu-demo').then((m) => m.StandardContextMenuDemo));
export const CellNotesDemo = dynamic(() => import('./cell-notes-demo').then((m) => m.CellNotesDemo));
export const MultiRangeSelectionDemo = dynamic(() => import('./multi-range-selection-demo').then((m) => m.MultiRangeSelectionDemo));
export const RowHeightDemo = dynamic(() => import('./row-height-demo').then((m) => m.RowHeightDemo));
export const RowEditDemo = dynamic(() => import('./row-edit-demo').then((m) => m.RowEditDemo));
export const AdvancedFilterDemo = dynamic(() => import('./advanced-filter-demo').then((m) => m.AdvancedFilterDemo));
export const PrintDemo = dynamic(() => import('./print-demo').then((m) => m.PrintDemo));
export const HeaderFiltersDemo = dynamic(() => import('./header-filters-demo').then((m) => m.HeaderFiltersDemo));
export const TouchDemo = dynamic(() => import('./touch-demo').then((m) => m.TouchDemo));
export const CardsDemo = dynamic(() => import('./cards-demo').then((m) => m.CardsDemo));
export const FillHandleDemo = dynamic(() => import('./fill-handle-demo').then((m) => m.FillHandleDemo));
export const SelectSearchDemo = dynamic(() => import('./select-search-demo').then((m) => m.SelectSearchDemo));
export const DateTimeEditorsDemo = dynamic(() => import('./date-time-editors-demo').then((m) => m.DateTimeEditorsDemo));
export const PopupSlotsDemo = dynamic(() => import('./popup-slots-demo').then((m) => m.PopupSlotsDemo));
export const PopupSlotsMenusDemo = dynamic(() => import('./popup-slots-menus-demo').then((m) => m.PopupSlotsMenusDemo));
export const PopupSlotsFilterDemo = dynamic(() => import('./popup-slots-filter-demo').then((m) => m.PopupSlotsFilterDemo));
export const MultiSelectDemo = dynamic(() => import('./multi-select-demo').then((m) => m.MultiSelectDemo));
export const EditorForRowDemo = dynamic(() => import('./editor-for-row-demo').then((m) => m.EditorForRowDemo));
export const ChangeTrackingDemo = dynamic(() => import('./change-tracking-demo').then((m) => m.ChangeTrackingDemo));
export const DiffViewDemo = dynamic(() => import('./diff-view-demo').then((m) => m.DiffViewDemo));
export const RangeDecorationsDemo = dynamic(() => import('./range-decorations-demo').then((m) => m.RangeDecorationsDemo));
export const NewRowDemo = dynamic(() => import('./new-row-demo').then((m) => m.NewRowDemo));
export const ExcelKeysDemo = dynamic(() => import('./excel-keys-demo').then((m) => m.ExcelKeysDemo));
export const TreeDataDemo = dynamic(() => import('./tree-data-demo').then((m) => m.TreeDataDemo));
export const SizingDemo = dynamic(() => import('./sizing-demo').then((m) => m.SizingDemo));
export const CellEventsDemo = dynamic(() => import('./cell-events-demo').then((m) => m.CellEventsDemo));
export const MotionDemo = dynamic(() => import('./motion-demo').then((m) => m.MotionDemo));
export const FindDemo = dynamic(() => import('./find-demo').then((m) => m.FindDemo));
export const FindReplaceDemo = dynamic(() => import('./find-replace-demo').then((m) => m.FindReplaceDemo));
export const RichCopyDemo = dynamic(() => import('./rich-copy-demo').then((m) => m.RichCopyDemo));
export const LocaleDemo = dynamic(() => import('./locale-demo').then((m) => m.LocaleDemo));
export const ConditionalFormatDemo = dynamic(() => import('./conditional-format-demo').then((m) => m.ConditionalFormatDemo));
export const DesignSystemsDemo = dynamic(() => import('./design-systems-demo').then((m) => m.DesignSystemsDemo));
export const UnstyledDemo = dynamic(() => import('./unstyled-demo').then((m) => m.UnstyledDemo));
export const SelectionClipboardDemo = dynamic(() => import('./selection-clipboard-demo').then((m) => m.SelectionClipboardDemo));
export const ValidationDemo = dynamic(() => import('./validation-demo').then((m) => m.ValidationDemo));
export const StateDemo = dynamic(() => import('./state-demo').then((m) => m.StateDemo));
export const LiveSortDemo = dynamic(() => import('./live-sort-demo').then((m) => m.LiveSortDemo));
export const LogTailDemo = dynamic(() => import('./log-tail-demo').then((m) => m.LogTailDemo));
export const SolidBasicGridDemo = dynamic(() => import('./solid-basic-grid-demo').then((m) => m.SolidBasicGridDemo));
export const BomDemo = dynamic(() => import('./bom-demo').then((m) => m.BomDemo));