// 変更(非依存化 ①): 型定義の本体は gridTypes.core.ts(React 非依存)へ移し、本ファイルは React 束縛
//   (変更 ⑤-2: 本体は core パッケージ @ishibashi0112/spreadsheet-grid-core にあり、本ファイルは React 版パッケージ側)
//   (node = ReactNode / style = CSSProperties / ref prop)を与える薄い層になりました。既存の import
//   パス・公開型名・型引数の数は不変です(GridColumn<T> 等の 25 型は F を ReactGridTypes で固定した
//   エイリアス、それ以外は core からの再エクスポート)。将来の Solid 版は同じ core に別の束ね型を
//   渡した束縛ファイルを持ちます。
import type { CSSProperties, ReactNode, Ref } from 'react';
// 変更(1.0 の準備): F つきの型は core の入口(semver の対象)から読みます。利用側が公開型のプロパティ(`columns` /
//   `renderCell` など)を推論のまま export したとき、d.ts がその型を core の入口の名前で書く(core の内部のパスを
//   指さない)ためです。tsc は型を、プログラムに読み込まれたモジュールのうち再公開している入口の名前で書きます。
import type * as Core from '@ishibashi0112/spreadsheet-grid-core';

// F に依存しない型はそのまま再エクスポートします(下の同名ローカル宣言が優先されます)。
export type * from '@ishibashi0112/spreadsheet-grid-core/internal/model/gridTypes.core';

// React の束ね型です(GridFrameworkTypes の React 版)。
export type ReactGridTypes = { node: ReactNode; style: CSSProperties };

export type CellRenderContext<T extends object> = Core.CellRenderContext<T, ReactGridTypes>;
/** 展開行(Master/Detail)の設定(`detailRow` prop)。各フィールドの説明は JSDoc と同梱の `API_REFERENCE.md`。 */
export type DetailRowOptions<T extends object> = Core.DetailRowOptions<T, ReactGridTypes>;
/** ラベル行(見出し / 区切り行)の設定(`labelRow` prop)。各フィールドの説明は JSDoc と同梱の `API_REFERENCE.md`。 */
export type LabelRowOptions<T extends object, L extends T = T> = Core.LabelRowOptions<T, ReactGridTypes, L>;
/** 合計行の設定(`totalRow` prop)。各フィールドの説明は JSDoc と同梱の `API_REFERENCE.md`。 */
export type TotalRowOptions<T extends object> = Core.TotalRowOptions<T, ReactGridTypes>;
/** `totalRow.renderCell` へ渡る合計行のセルの文脈。 */
export type TotalRowCellContext<T extends object> = Core.TotalRowCellContext<T, ReactGridTypes>;
/** フィルハンドルの設定(`fillHandle` prop)。各フィールドの説明は JSDoc と同梱の `API_REFERENCE.md`。 */
export type FillHandleOptions<T extends object> = Core.FillHandleOptions<T, ReactGridTypes>;
/** `fillHandle.getFillValue` へ渡る、埋めるセル 1 つぶんのパラメータ。 */
export type GridFillValueParams<T extends object> = Core.GridFillValueParams<T, ReactGridTypes>;
export type CellStyleContext<T extends object> = Core.CellStyleContext<T, ReactGridTypes>;
/** 条件付き書式(`GridColumn.conditionalFormat`)。`dataBar` / `colorScale` / `chips`。 */
export type GridConditionalFormat<T extends object> = Core.GridConditionalFormat<T, ReactGridTypes>;
// 追加(2.10.0 / カード表示)
/** カード表示(`view="cards"`)の設定(`cardView` prop)。 */
export type GridCardViewOptions<T extends object> = Core.GridCardViewOptions<T, ReactGridTypes>;
/** `cardView.renderCard` へ渡るカード 1 枚の文脈。 */
export type GridCardContext<T extends object> = Core.GridCardContext<T, ReactGridTypes>;
export type HeaderRenderContext<T extends object> = Core.HeaderRenderContext<T, ReactGridTypes>;
// 追加(1.6.0 / 列見出しの多段化)
/** 列のグループ(`columnGroups` prop の要素)。各フィールドの説明は JSDoc と同梱の `API_REFERENCE.md`の「列のグループ」節。 */
export type GridColumnGroup = Core.GridColumnGroup<ReactGridTypes>;
/** `GridColumnGroup.renderHeader` へ渡る文脈。 */
export type ColumnGroupHeaderRenderContext = Core.ColumnGroupHeaderRenderContext<ReactGridTypes>;
export type CellValueFormatterParams<T extends object> = Core.CellValueFormatterParams<T, ReactGridTypes>;
export type CellValueFormatter<T extends object> = Core.CellValueFormatter<T, ReactGridTypes>;
export type GridColumnEditor<T extends object> = Core.GridColumnEditor<T, ReactGridTypes>;
export type CellEditorContext<T extends object> = Core.CellEditorContext<T, ReactGridTypes>;
export type CellValidationContext<T extends object> = Core.CellValidationContext<T, ReactGridTypes>;
export type GridAggFuncParams<T extends object> = Core.GridAggFuncParams<T, ReactGridTypes>;
export type GridAggFunc<T extends object> = Core.GridAggFunc<T, ReactGridTypes>;
/** 列定義(`columns` prop の要素)。各フィールドの説明は JSDoc と同梱の `API_REFERENCE.md`の「GridColumn props」表。 */
export type GridColumn<T extends object> = Core.GridColumn<T, ReactGridTypes>;
export type GetFilterOptionsParams<T extends object> = Core.GetFilterOptionsParams<T, ReactGridTypes>;
// 追加(1.10.0 / 入力行)
/** 入力行(`newRow`)のオプション(`placeholder`)。 */
export type GridNewRowOptions<T extends object> = Core.GridNewRowOptions<T, ReactGridTypes>;
// 追加(1.7.0 / 検索できる選択エディタ)
/** select エディタの `loadOptions` へ渡る引数(`query` / `row` / `rowKey` / `column` / `signal`)。 */
export type GridSelectLoadOptionsParams<T extends object> = Core.GridSelectLoadOptionsParams<T, ReactGridTypes>;
// 追加(1.16.0 / セルの結合)
/** 列の `spanRows` の関数の引数(`valueA` / `valueB` / `rowA` / `rowB` / `column`)。 */
export type GridSpanRowsParams<T extends object> = Core.GridSpanRowsParams<T, ReactGridTypes>;
/** 列の `colSpan` の引数(`row` / `rowIndex` / `rowKey` / `column` / `value`)。 */
export type GridColSpanContext<T extends object> = Core.GridColSpanContext<T, ReactGridTypes>;
export type SpreadsheetGridSlotContext<T extends object> = Core.SpreadsheetGridSlotContext<T, ReactGridTypes>;
export type GridContextMenuTarget<T extends object> = Core.GridContextMenuTarget<T, ReactGridTypes>;
/** `getContextMenuItems` / `onContextMenuOpen` へ渡る右クリックの文脈。 */
export type GridContextMenuParams<T extends object> = Core.GridContextMenuParams<T, ReactGridTypes>;
// 追加(G-1): セル操作の通知(onCellClick / onCellDoubleClick / onActiveCellChange)の引数型です。
/** セル操作の通知(`onCellClick` / `onCellDoubleClick` / `onActiveCellChange`)が指すデータセル。 */
export type GridCellRef<T extends object> = Core.GridCellRef<T, ReactGridTypes>;
/** `onCellClick` の引数(`GridCellRef` + DOM 標準の `MouseEvent`)。 */
export type GridCellEventParams<T extends object> = Core.GridCellEventParams<T, ReactGridTypes>;
/** `onCellDoubleClick` の引数(`GridCellEventParams` + 既定の動作を止める `preventDefault()`)。 */
export type GridCellDoubleClickParams<T extends object> = Core.GridCellDoubleClickParams<T, ReactGridTypes>;
/** スクロール位置インジケーターの設定(`scrollHint` prop)。各フィールドの説明は JSDoc と同梱の `API_REFERENCE.md`。 */
export type ScrollHintOptions<T extends object = object> = Core.ScrollHintOptions<T, ReactGridTypes>;
export type GridContextMenuActionItem = Core.GridContextMenuActionItem<ReactGridTypes>;
export type GridContextMenuLabelItem = Core.GridContextMenuLabelItem<ReactGridTypes>;
export type GridContextMenuCustomItem = Core.GridContextMenuCustomItem<ReactGridTypes>;
export type GridContextMenuItem = Core.GridContextMenuItem<ReactGridTypes>;
/** `getContextMenuItems` が返す配列の 1 つ(項目か標準の項目の名前。1.18.0 から)。 */
export type GridContextMenuEntry = Core.GridContextMenuEntry<ReactGridTypes>;
// 追加(2.4.0 / ポップアップの差し替え口の 2 回目): renderMenu / renderMenuItem / renderNoteEditor / renderFindBar へ渡すもの。
/** メニューの押せる項目(`renderMenu` の `ctx.items` と `renderMenuItem` の 1 つ目の引数)。 */
export type GridMenuActionItem = Core.GridMenuActionItem<ReactGridTypes>;
/** 小メニューを持つ項目(列メニューの「列の固定」)。 */
export type GridMenuSubmenuItem = Core.GridMenuSubmenuItem<ReactGridTypes>;
export type GridMenuLabelItem = Core.GridMenuLabelItem<ReactGridTypes>;
export type GridMenuCustomItem = Core.GridMenuCustomItem<ReactGridTypes>;
/** メニューの項目(`renderMenu` の `ctx.items` の 1 つ)。 */
export type GridMenuItem = Core.GridMenuItem<ReactGridTypes>;
/** `renderMenu` へ渡すもの。 */
export type GridMenuContext<T extends object> = Core.GridMenuContext<T, ReactGridTypes>;
/** `renderNoteEditor` へ渡すもの。 */
export type GridNoteEditorContext = Core.GridNoteEditorContext<ReactGridTypes>;
/** `renderFindBar` へ渡すもの。 */
export type GridFindBarContext = Core.GridFindBarContext<ReactGridTypes>;
/** 検索バーの置換の段(`renderFindBar` の `ctx.replace`)。 */
export type GridFindReplaceContext = Core.GridFindReplaceContext<ReactGridTypes>;
/** 列の `renderFilter` へ渡すもの。 */
export type GridFilterContext = Core.GridFilterContext<ReactGridTypes>;
export type GridSlotProps = Core.GridSlotProps<ReactGridTypes>;
export type GridResolvedSlot = Core.GridResolvedSlot<ReactGridTypes>;
export type GridResolvedSlots = Core.GridResolvedSlots<ReactGridTypes>;
/** パーツ別スロット(`classNames` prop)。各値は class 文字列か `{ className, style }`。 */
export type GridClassNames = Core.GridClassNames<ReactGridTypes>;
// props だけは React 固有の ref prop(ref-as-prop。命令的ハンドル SpreadsheetGridHandle)を足します。
/**
 * `SpreadsheetGrid` の props。各フィールドの説明は JSDoc と同梱の `API_REFERENCE.md`の「SpreadsheetGrid props」表。
 */
// 変更(段階 2 DU-27): L は labelRow のラベル行の型です(isLabelRow の型ガードから推論。既定は T)。
export type SpreadsheetGridProps<T extends object, L extends T = T> = Core.SpreadsheetGridProps<T, ReactGridTypes, L> & {
  // 追加(imperative API #1): React 19 の ref-as-prop。React 18 では公開コンポーネントを withRefProp が forwardRef で包みます。
  /**
   * 命令的 API(`SpreadsheetGridHandle`)を受け取る ref(利用側で `forwardRef` は不要。React 18.3 / 19 のどちらも同じ)。
   * 例: `const gridRef = useRef<SpreadsheetGridHandle<Row>>(null)` → `<SpreadsheetGrid ref={gridRef} … />`。
   */
  ref?: Ref<Core.SpreadsheetGridHandle<T>> | undefined;
};