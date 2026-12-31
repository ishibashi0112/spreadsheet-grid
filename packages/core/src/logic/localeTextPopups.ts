// 追加(英語対応): 遅れて読み込む部品(列フィルター・ツールパネル・日付のカレンダー)だけが使う文言の既定(日本語)です。
//   最初に読み込む部品の文言は localeText.ts。ここをその部品からだけ読み込むので、初期 JS には入りません。
import type { GridLocaleText } from '../model/gridTypes.core';
import type { ResolvedGridLocaleText } from './localeText';
import {
  DEFAULT_FILTERING_LOCALE_TEXT,
  withFilterOperatorTexts,
} from './localeTextFeatures';
import { DEFAULT_ADVANCED_FILTER_LOCALE_TEXT } from './localeTextOptionalFeatures';

// 変更(1.17.0 / 見出しのフィルター欄): 演算子のラベルの本体はフィルターの機能の表(logic/localeTextFeatures)。公開している
//   この表の形は変えないため、同じ値を足します(`/* @__PURE__ */` の呼び出し = 使わない構成の初期 JS に表を残さない)。
export const DEFAULT_POPUP_LOCALE_TEXT = /* @__PURE__ */ withFilterOperatorTexts({
  apply: '適用',
  // 追加(1.1.0 / RV2-L2): ツールパネル(role="dialog")の読み上げの名前。
  toolPanelLabel: 'ツールパネル',
  // 追加(2.12.0 / WCAG 2.5.7): ツールパネルを引かずに動かすボタン。
  toolPanelMove: 'パネルを画面の反対側へ動かす(矢印キーで少しずつ)',
  columnsPinnedLeft: '左固定',
  columnsUnpinned: '固定なし',
  columnsPinnedRight: '右固定',
  columnsHideAll: 'すべての列を非表示(先頭の列は残ります)',
  columnsShowAll: 'すべての列を表示',
  columnsDragToReorder: 'ドラッグか ↑ / ↓ で並べ替え',
  columnsDragWithinSection: 'ドラッグか ↑ / ↓ で並べ替え(同じセクション内のみ)',
  columnsReorderUnavailable: 'この表では列を並べ替えられません',
  columnsReorderWhileSearching: '検索中は並べ替えできません',
  columnsGroupedHint: 'グループ化している列です(値は自動グループ列に出ます)',
  // 追加(1.6.0 / 列見出しの多段化): 列のタブのグループの見出し(列をまとめて表示 / 非表示)と、グループの中の列のつまみ。
  columnsToggleGroup: '{group} の列をまとめて表示 / 非表示',
  columnsDragWithinGroup: 'ドラッグか ↑ / ↓ で並べ替え(同じグループ内のみ)',
  // 追加(2.12.0 / アクセシビリティ): つまみを ↑ / ↓ で動かしたときに読み上げる文。
  columnsMoved: '{column} を {position} 番目へ動かしました',
  columnsSearchPlaceholder: '検索...',
  columnsNoMatches: '該当する列がありません',
  columnsReset: 'すべての列を初期状態に戻す',
  columnsUnavailable: 'この表では列の表示/非表示とリセットは使えません',
  globalFilterTitle: 'グローバルフィルター',
  globalFilterRows: '"{text}" を含む行',
  clearGlobalFilterTitle: 'グローバルフィルターをクリア',
  noColumnFilters: '適用中の列フィルターはありません',
  addFilterLabel: 'フィルターを追加する列を選択',
  addFilter: '+ フィルターを追加…',
  addFilterNone: '+ 追加できる列がありません',
  sortPanelEmpty: '並び替えは設定されていません',
  sortPanelDrag: 'ドラッグか ↑ / ↓ で優先順位を変更',
  sortPanelMoved: '{column} を優先順位 {priority} へ動かしました',
  sortPanelDisabled: '並び替えが無効です',
  sortPanelNeedsTwo: 'レベルが 2 件以上のとき並べ替えできます',
  sortPanelAscending: '昇順',
  sortPanelAscendingShort: '昇順',
  sortPanelDescending: '降順',
  sortPanelDescendingShort: '降順',
  // 追加(アクセシビリティ): 並び替えのタブの、列を選ぶ欄の読み上げの名前。
  sortPanelColumn: '並び替え {priority} の列',
  sortPanelRemove: 'このレベルを削除',
  sortPanelAllUsed: 'すべての列が並び替えに使われています',
  sortPanelAddHint: '並び替えの基準を追加します',
  sortPanelAdd: '＋ 基準を追加',
  sortPanelClearHint: 'すべての並び替えを解除します',
  sortPanelReadOnly: '並び替えが無効のため編集できません',
  filterTitle: '列フィルター: {column}',
  filterCollecting: '候補を収集中… {percent}%',
  filterOptionsLoading: '候補を取得中…',
  filterOptionsLoadingShort: '取得中…',
  filterOptionsFailed: '候補の取得に失敗しました',
  filterOptionsFailedShort: '取得失敗',
  filterOptionsTruncated: '（先頭のみ・打ち切り）',
  filterSearchPlaceholder: '検索（Enter で確定）',
  filterSelectAll: '（すべて選択）',
  filterSelectAllResults: '（検索結果をすべて選択）',
  filterNoOptionsSource: '候補が未指定です（serverSide では列に filterOptions などの候補供給が必要）',
  filterNoMatches: '一致する候補がありません',
  filterSelectedCount: '選択中: {selected} / {total} 件',
  filterShownCount: '（表示中 {count} 件）',
  filterMatchCount: '一致 {count} 件',
  filterTotalCount: '全 {count} 件',
  filterOptionCount: '候補数: {count}',
  filterAll: '（すべて）',
  filterConditionSection: '条件',
  filterValuesSection: '値',
  filterOperator: '条件の演算子',
  filterValue: '条件の値',
  filterValuePlaceholder: '値',
  filterMin: '下限',
  filterMax: '上限',
  filterRangeSeparator: '〜',
  filterNoValue: 'この演算子は値入力を使いません',
  filterDate: '条件の日付',
  filterStartDate: '開始日',
  filterEndDate: '終了日',
  filterTextPlaceholder: '部分一致で絞り込み',
  filterTextHint: '部分一致検索です',
  filterCurrentValue: '現在値: {value}',
  filterAddCondition: '＋ 条件を追加',
  filterRemoveCondition: '条件を消す',
  filterJoin: '条件のつなぎ方',
  filterJoinAnd: 'かつ(AND)',
  filterJoinOr: 'または(OR)',
  filterSecondCondition: '2 つ目の条件',
  treeExpand: '展開する',
  treeCollapse: '折りたたむ',
  dateTreeYear: '{year} 年',
  dateTreeMonth: '{month} 月',
  dateTreeDay: '{day} 日',
  calendarWeekdays: ['日', '月', '火', '水', '木', '金', '土'],
  calendarMonths: ['1月', '2月', '3月', '4月', '5月', '6月', '7月', '8月', '9月', '10月', '11月', '12月'],
  calendarTitle: '{year}年 {month}月',
  calendarYear: '{year}年',
  // 追加(2.3.0 / ポップアップの差し替え口の 1 回目): renderCalendar / renderCalendarDay の day.label。
  calendarDay: '{year}年{month}月{day}日',
  calendarOpen: 'カレンダーを開く',
  calendarClose: 'カレンダーを閉じる',
  calendarPrevious: '前へ',
  calendarNext: '次へ',
  calendarChangeView: '表示単位を切り替える',
  calendarBack: '← 戻る',
  calendarToday: '今日',
  // 追加(1.21.0 / 詳細フィルター): ツールパネルの「フィルター」のタブの詳細フィルターの組み立ての画面。
  advancedFilterRootJoin: '{join} の条件に合う行',
  advancedFilterJoinAll: 'すべて',
  advancedFilterJoinAny: 'いずれか',
  advancedFilterGroupJoin: 'まとまり: {join} に合う',
  advancedFilterJoinAnd: 'かつ',
  advancedFilterJoinOr: 'または',
  advancedFilterAddCondition: '+ 条件',
  advancedFilterAddGroup: '+ まとまり',
  advancedFilterRemoveCondition: 'この条件を消す',
  advancedFilterRemoveGroup: 'このまとまりを消す',
  advancedFilterConditionGroup: '条件 {index}',
  advancedFilterColumn: '列',
  advancedFilterOperator: '条件',
  advancedFilterValue: '値',
  advancedFilterRangeStart: '始め',
  advancedFilterRangeEnd: '終わり',
  advancedFilterRangeSeparator: '〜',
  advancedFilterEmpty: '条件はまだありません。「+ 条件」で足します。',
  advancedFilterHint: '値の入っていない条件と読めない値の条件は使いません(列の枠が点線)。',
  advancedFilterOthers: 'ほかに {items} も「かつ」で効いています。',
  advancedFilterOthersColumns: '列フィルター({count} 列)',
  advancedFilterOthersSearch: '全体の検索',
  advancedFilterOthersSeparator: '・',
  advancedFilterDirty: '適用していない変更があります',
  advancedFilterClean: '表の絞り込みと同じです',
  advancedFilterRevert: '元に戻す',
  advancedFilterClearAll: 'すべて消す',
  advancedFilterNoColumns: '絞り込める列がありません',
  advancedFilterChoicesTruncated: '候補は先頭の {count} 件です',
  advancedFilterChoicesPartial: '候補は先頭の {rows} 行から集めました',
  advancedFilterChoicesEmpty: '候補がありません',
  operatorNotContains: 'を含まない',
  operatorAnyOf: 'のどれか',
  operatorNoneOf: 'のどれでもない',
} satisfies Partial<GridLocaleText>);

// 遅れて読み込む部品が読む文言(本体の文言 + ここの文言 + フィルターの管理の文言)。
// 変更(1.21.0): 詳細フィルターの機能の文言(チップ・一覧の名前と要約)も入れます(ツールパネルの「フィルター」のタブが使う)。
export type PopupLocaleText = ResolvedGridLocaleText &
  Readonly<
    Pick<
      GridLocaleText,
      | keyof typeof DEFAULT_POPUP_LOCALE_TEXT
      | keyof typeof DEFAULT_FILTERING_LOCALE_TEXT
      | keyof typeof DEFAULT_ADVANCED_FILTER_LOCALE_TEXT
    >
  >;

// グリッドが渡した文言(ResolvedGridLocaleText)の残りを、ここの既定で埋めます。
// 変更(英語対応): ツールパネルのフィルター / 並べ替え / 列のタブは、フィルターのチップのバーと同じ文言(localeTextFiltering.ts)も使います。
export const resolvePopupLocaleText = (texts: ResolvedGridLocaleText): PopupLocaleText => ({
  ...DEFAULT_POPUP_LOCALE_TEXT,
  ...DEFAULT_FILTERING_LOCALE_TEXT,
  ...DEFAULT_ADVANCED_FILTER_LOCALE_TEXT,
  ...texts,
});