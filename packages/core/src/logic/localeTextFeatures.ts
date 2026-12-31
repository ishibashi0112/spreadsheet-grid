// 追加(英語対応): 機能だけが使う文言の既定(日本語)です。機能ごとの表で、その機能(React 版の features/<名前>)だけが
//   読み込みます(使わない構成の初期 JS に入れないため。/lite)。キーと意味は gridTypes.core の GridLocaleText、英語は locales/en.ts。
//   表を機能ごとのファイルに分けないのは、全部入りで文言が離れて置かれ gzip が約 0.4KB 増えたため。
// 変更(後から読む入口 2026-12-17): ここには既定で入っている機能(後から読む入口 /lazy が最初から読む機能)の表だけを置き、
//   書いたときだけ使う機能の表は logic/localeTextOptionalFeatures へ分けました。1 つのファイルのままだと、/lazy の最初の
//   JS に使わない機能の文言まで入るため(束ねる道具はファイルの単位で置き場所を決める)。
import type { GridLocaleText } from '../model/gridTypes.core';

// 選択範囲の集計(selectionAggregates の機能)
export const DEFAULT_AGGREGATES_LOCALE_TEXT = {
  aggregateAverage: '平均',
  aggregateCount: 'データの個数',
  aggregateSum: '合計',
  aggregateComputing: '集計中… {percent}%',
  aggregatePartial: '読み込み済みの行のみ',
} satisfies Partial<GridLocaleText>;

// 追加(1.17.0 / 見出しのフィルター欄): 列フィルターの演算子のラベル(フィルターの機能の表に入れる)。これまでは列フィルター
//   (後から読む部品)の表だけにあり、見出しのフィルター欄の条件のボタンも使うのでここへ移しました。公開している
//   DEFAULT_POPUP_LOCALE_TEXT の形は変えないので、そちらにも同じ値を入れます(logic/localeTextPopups)。
export const DEFAULT_FILTER_OPERATOR_LOCALE_TEXT = {
  operatorEquals: 'に等しい',
  operatorNotEquals: 'に等しくない',
  operatorGreaterThanOrEqual: '以上',
  operatorGreaterThan: 'より大きい',
  operatorLessThanOrEqual: '以下',
  operatorLessThan: '未満',
  operatorBetween: '範囲',
  operatorContains: 'を含む',
  operatorStartsWith: 'で始まる',
  operatorEndsWith: 'で終わる',
  operatorOnOrAfter: '以降',
  operatorOnOrBefore: '以前',
  operatorBlank: '空白',
  operatorNotBlank: '空白でない',
} satisfies Partial<GridLocaleText>;

// 演算子のラベルを足した表を作ります。モジュール直下のスプレッドは、束ねる道具(esbuild など)が副作用があるかもしれないと
//   見て残すため、`/* @__PURE__ */` を付けた呼び出しにして、使わない構成(機能なしの /lite・Solid 版の機能なし)から表を
//   消せるようにします(locales/en.ts の withFilterTexts と同じ。直接スプレッドしたら Solid 版の機能なしの初期 JS に約 6KB 入った)。
export const withFilterOperatorTexts = <T extends object>(texts: T): T & typeof DEFAULT_FILTER_OPERATOR_LOCALE_TEXT => ({
  ...texts,
  ...DEFAULT_FILTER_OPERATOR_LOCALE_TEXT,
});

// フィルターのチップのバーと管理(filtering の機能とツールパネル)
export const DEFAULT_FILTERING_LOCALE_TEXT = /* @__PURE__ */ withFilterOperatorTexts({
  clearAll: 'すべてクリア',
  groupedColumnTitle: '{column}(グループ化中)',
  filterHiddenColumn: '(非表示列)',
  filterGroupedColumn: '(グループ化中)',
  filterJumpUnavailable: '非表示列のためジャンプ編集できません(× でクリアは可能)',
  filterEditUnderGroup: 'グループの列の見出しの下で編集',
  filterJump: 'この列へジャンプして編集',
  filterEditFor: '{column} のフィルターを編集',
  filterClear: 'この列のフィルターをクリア',
  filterClearFor: '{column} のフィルターをクリア',
  filterCurrentNone: '（なし）',
  filterCurrentExcluded: '{count}件を除外中',
  filterCurrentSelected: '{count}件を選択中',
  // 変更(1.17.0 / 見出しのフィルター欄): 演算子のラベル(見出しのフィルター欄の条件のボタンも使う)は上の withFilterOperatorTexts で足す。
} satisfies Partial<GridLocaleText>);

// 追加(1.19.0): 複数の範囲の選択(multiRangeSelection の機能)。下部バーの「ほか N」と、コピー・切り取り・貼り付けが
//   できないときにセルの近くに出す案内。
export const DEFAULT_MULTI_RANGE_SELECTION_LOCALE_TEXT = {
  selectionMore: 'ほか {count}',
  copyMultipleRangesUnavailable: '複数の範囲ではコピーできません',
  cutMultipleRangesUnavailable: '複数の範囲では切り取りできません',
  pasteMultipleRangesUnavailable: '複数の範囲には 1 つのセルだけ貼り付けられます',
  addRangeHint: '範囲を足します。矢印で移り、Shift+矢印で広げます(Esc でやめる)',
} satisfies Partial<GridLocaleText>;

// 列の並べ替え(columnReorder の機能)。引かずに動かしたとき(列メニューと Alt+Shift+← / →)に読み上げる文。
export const DEFAULT_COLUMN_REORDER_LOCALE_TEXT = {
  columnMoved: '{column} を {position} 列目へ動かしました',
  columnMoveBlocked: 'これより先へは動かせません',
} satisfies Partial<GridLocaleText>;

// 列メニュー(columnMenu の機能)
export const DEFAULT_COLUMN_MENU_LOCALE_TEXT = {
  menuFilter: 'フィルター…',
  menuSortAscending: '昇順で並び替え',
  menuSortDescending: '降順で並び替え',
  menuManageSort: '並び替えを管理…',
  menuManageFilters: 'フィルターを管理…',
  menuGroupBy: 'この列でグループ化',
  menuUngroup: 'グループ化を外す',
  menuPin: '列の固定',
  menuPinNone: '固定しない',
  menuPinLeft: '左に固定',
  menuPinRight: '右に固定',
  menuPinUnavailable: 'この表では列の固定を変えられません',
  // 追加(2.12.0 / アクセシビリティ): 引かずに列を 1 つ隣へ動かす項目と、幅を打つ欄。
  menuMoveLeft: '左へ移動',
  menuMoveRight: '右へ移動',
  menuMoveGroupLeft: '{group} を左へ移動',
  menuMoveGroupRight: '{group} を右へ移動',
  menuColumnWidth: '列の幅…',
  columnWidthTitle: '{column} の幅',
  columnWidthNarrower: '狭くする',
  columnWidthWider: '広くする',
  columnWidthDone: '決定',
  columnWidthChanged: '{column} の幅 {width} ピクセル',
  menuAutosize: 'この列の幅を自動調整',
  menuAutosizeAll: 'すべての列の幅を自動調整',
  menuColumns: '列の表示',
  menuResetColumns: '列のリセット',
  menuResetUnavailable: 'この表では列をリセットできません',
} satisfies Partial<GridLocaleText>;