// 追加(後から読む入口 2026-12-17): 書いたときだけ使う機能の文言の既定(日本語)です。logic/localeTextFeatures から分けました
//   (既定で入っている機能の表はあちら)。後から読む入口 /lazy では、ここは使う機能を読み込んだときに一緒に読まれます。
//   キーと意味は gridTypes.core の GridLocaleText、英語は locales/en.ts。
import type { GridLocaleText } from '../model/gridTypes.core';

// 見出しのフィルター欄(headerFilters の機能)
export const DEFAULT_HEADER_FILTERS_LOCALE_TEXT = {
  headerFilterLabel: '{column} のフィルター',
  headerFilterOperator: '{column} の条件の種類',
  headerFilterClear: '{column} の条件を消す',
  headerFilterInvalidNumber: '数の条件として読めません(例: >1000、10..50、!=0)',
  headerFilterInvalidDate: '日付の条件として読めません(例: >=12/1、12/1..12/31)',
  headerFilterPlaceholderText: '含む…',
  headerFilterPlaceholderNumber: '例: >1000',
  headerFilterPlaceholderDate: '例: >=12/1',
  headerFilterPlaceholderNumberRange: '例: 10..50',
  headerFilterPlaceholderDateRange: '例: 12/1..12/31',
  headerFilterPlaceholderValue: '値',
  headerFilterAll: 'すべて',
  headerFilterSelected: '{count} 件',
} satisfies Partial<GridLocaleText>;

// 行グループの行(grouping の機能)
export const DEFAULT_GROUPING_LOCALE_TEXT = {
  expandGroup: '{group} を展開',
  collapseGroup: '{group} を折りたたみ',
  groupRowCount: '({count}件)',
  // 追加(アクセシビリティ N-7): 2 段目より深いグループの見出しのセルの説明(読み上げだけ)。
  groupRowLevel: '{level} 階層目',
} satisfies Partial<GridLocaleText>;

// 行ドラッグのハンドル(rowDrag の機能)
export const DEFAULT_ROW_DRAG_LOCALE_TEXT = {
  dragRow: 'ドラッグで行を移動',
  dragRowDisabled: 'ソート / フィルター適用中は行を並び替えできません',
  // 追加(1.13.0 のレビュー DB-1): 差分の表示で削除の行を出している間。
  dragRowDisabledRemoved: '削除した行を表示している間は行を並び替えできません',
  dragRowLabel: '行 {row}',
  // 追加(2.12.0 / アクセシビリティ): 引かずに動かしたときの読み上げ(画面には出さない)。
  rowMoved: '{row} を {position} 行目へ動かしました',
  rowMoveBlocked: 'これより先へは動かせません',
} satisfies Partial<GridLocaleText>;

// 追加(1.1.0): 固定行の行見出しの読み上げの名前(pinnedRows の機能)
export const DEFAULT_PINNED_ROWS_LOCALE_TEXT = {
  pinnedTopRow: '上に固定 {row}',
  pinnedBottomRow: '下に固定 {row}',
} satisfies Partial<GridLocaleText>;

// 追加(1.6.0 / 多段の列見出し): 列のグループの見出しの開閉ボタンと掴み手の読み上げの名前(columnGroups の機能)
export const DEFAULT_COLUMN_GROUPS_LOCALE_TEXT = {
  expandColumnGroup: '{group} を開く',
  collapseColumnGroup: '{group} を閉じる',
  dragColumnGroup: 'ドラッグで {group} を移動',
} satisfies Partial<GridLocaleText>;

// 追加(1.9.0 / ツリーデータ): 開閉の印の読み上げの名前とツールチップ(treeData の機能)
export const DEFAULT_TREE_DATA_LOCALE_TEXT = {
  expandTreeRow: '{row} を開く',
  collapseTreeRow: '{row} を閉じる',
  // 追加(1.9.0 の実アプリの点検 T4-10): 木の列の値が空か空白だけの行の {row}(展開行の印の「行 3」とそろえる)。
  treeRowNumber: '行 {row}',
  // 追加(アクセシビリティ N-8): 2 段目より深い行の木の列のセルの説明(読み上げだけ)。
  treeRowLevel: '{level} 階層目',
} satisfies Partial<GridLocaleText>;

// 追加(1.10.0): 入力行の空の行の文字と行番号の読み上げの名前(newRow の機能)
export const DEFAULT_NEW_ROW_LOCALE_TEXT = {
  newRowPlaceholder: 'ここに入力して行を追加',
  newRowHeader: '新しい行',
  newRowDraftHeader: '新しい行(下書き)',
} satisfies Partial<GridLocaleText>;

// 追加(1.7.0): 検索できる選択エディタの一覧の取得中・失敗・0 件(selectSearch の機能。「再試行」と「候補がありません」は本体の
//   retry / noOptions)
export const DEFAULT_SELECT_SEARCH_LOCALE_TEXT = {
  selectSearchLoading: '候補を取得中…',
  selectSearchFailed: '候補の取得に失敗しました',
  selectSearchNoMatch: '一致する候補がありません',
} satisfies Partial<GridLocaleText>;

// 追加(1.11.0): 複数選択のエディタの一覧の下の操作の説明と、一覧の取得中・失敗・0 件(multiSelect の機能。検索できる選択エディタと
//   同じ文だが、機能ごとに表を分けるので別のキー)
export const DEFAULT_MULTI_SELECT_LOCALE_TEXT = {
  multiSelectHint: 'Space で選ぶ、Enter で確定、Esc で取り消し',
  // 追加(1.11.0 の実アプリの点検 ED4-02 / ED4-10): 検索のある列(打った文字があれば Enter で候補を足す)。
  multiSelectSearchHint: '打って Enter で足す、Enter で確定、Esc で取り消し',
  multiSelectLoading: '候補を取得中…',
  multiSelectFailed: '候補の取得に失敗しました',
  multiSelectNoMatch: '一致する候補がありません',
} satisfies Partial<GridLocaleText>;

// 追加(1.8.0): 変更の追跡(changeTracking の機能。trackChanges)の件数・セルの説明・右クリックの項目
export const DEFAULT_CHANGE_TRACKING_LOCALE_TEXT = {
  unsavedChanges: '未保存 {rows} 行・{cells} セル',
  unsavedCell: '未保存(変更前: {value})',
  unsavedEmptyValue: '(空)',
  unsavedChecked: 'オン',
  unsavedUnchecked: 'オフ',
  unsavedRow: '未保存の変更あり',
  // 追加(1.9.0 の実アプリの点検 T1-04 / T3-05。案 A「閉じた親の行番号に点」)。
  unsavedInClosedTreeRow: '閉じた中に未保存の変更あり',
  // 追加(1.10.0 / trackChanges={{ rows: true }}): 足した行と消した行の件数と、足した行の行番号の説明。
  unsavedAddedRows: '追加 {rows} 行',
  unsavedRemovedRows: '削除 {rows} 行',
  unsavedRowChanges: '未保存 {changes}',
  unsavedSeparator: '・',
  unsavedAddedRow: '追加した行(未保存)',
  revertCellChanges: 'このセルの変更を取り消す',
  revertRowChanges: 'この行の変更を取り消す',
  revertSelectionChanges: '選択範囲の変更を取り消す',
} satisfies Partial<GridLocaleText>;

// 追加(1.13.0): 差分の表示(diffView の機能。trackChanges の baseline)の下部バーの件数と変更を回るボタン・セルと行の説明。
//   行の追加と削除の数は変更の追跡の文言(unsavedAddedRows / unsavedRemovedRows / unsavedSeparator)を使う(差分の表示は変更の
//   追跡の機能も要る)。
export const DEFAULT_DIFF_VIEW_LOCALE_TEXT = {
  diffChanges: '変更 {cells} セル({rows} 行)',
  diffComparing: '比べています…',
  diffPrevChange: '前の変更へ',
  diffNextChange: '次の変更へ',
  diffChangedCell: '変更(前: {value})',
  diffChangedRow: '変更あり',
  diffAddedRow: '追加した行',
  diffRemovedRow: '削除した行',
  // 追加(1.13.0 の実アプリでの点検 RD4-02): ▲ ▼ で回った先の読み上げ(aria-live)。
  diffNavCell: '{row} の {column}: {change}({position} / {total})',
  diffNavRow: '{change}: {row}({position} / {total})',
  // 追加(1.13.0 の実アプリでの点検 RD2-10): changedOnly で変更が 1 つも無いときの空の表の文字。
  diffNoChanges: '変更はありません',
} satisfies Partial<GridLocaleText>;

// 追加(1.2.0 / 1.1.0 の確かめ直し RV3-H2): 右クリックメニューの読み上げの名前(contextMenu の機能)
export const DEFAULT_CONTEXT_MENU_LOCALE_TEXT = {
  contextMenuCell: 'セルのメニュー',
  contextMenuRow: '行のメニュー',
} satisfies Partial<GridLocaleText>;

// 追加(1.18.0): 右クリックの標準の項目(standardContextMenu の機能。enableContextMenu="standard" / params.defaultItems)
export const DEFAULT_STANDARD_CONTEXT_MENU_LOCALE_TEXT = {
  contextMenuCut: '切り取り',
  contextMenuCopy: 'コピー',
  contextMenuPaste: '貼り付け',
  contextMenuPasteFailed: 'クリップボードを読めませんでした。{key} で貼り付けてください',
  contextMenuInsertRowAbove: '上に行を挿入',
  contextMenuInsertRowsAbove: '上に {count} 行を挿入',
  contextMenuInsertRowBelow: '下に行を挿入',
  contextMenuInsertRowsBelow: '下に {count} 行を挿入',
  // 追加(2.12.0 / アクセシビリティ): 引かずに行を動かす・範囲を埋める項目。
  contextMenuMoveRowUp: '行を上へ動かす',
  contextMenuMoveRowDown: '行を下へ動かす',
  contextMenuDeleteRow: '行を削除',
  contextMenuDeleteRows: '{count} 行を削除',
  contextMenuClearContents: '内容を消す',
  contextMenuSelectRange: 'ここから範囲を選ぶ',
  selectRangeHint: '範囲の終わりのセルを押してください(Esc でやめる)',
  contextMenuFillSeries: '連続データで埋める',
  contextMenuFillSeriesPreview: '連続データで埋める({first}、{second}、…)',
  contextMenuFillCopy: 'コピーで埋める',
  // 埋めたときの読み上げ(画面には出さない)。
  cellsFilled: '{count} 個のセルを埋めました',
  contextMenuAddNote: 'メモを追加',
  contextMenuEditNote: 'メモを編集',
  contextMenuDeleteNote: 'メモを削除',
  contextMenuViewNote: 'メモを見る',
  contextMenuFilterByValue: '「{value}」で絞り込む',
  contextMenuFilterByBlank: '空白で絞り込む',
  contextMenuSortAscending: '昇順で並び替え',
  contextMenuSortDescending: '降順で並び替え',
} satisfies Partial<GridLocaleText>;

// 追加(1.18.0): 画面で書けるメモ(cellNotes の機能。cellNotes / onCellNotesChange)の画面
export const DEFAULT_CELL_NOTES_LOCALE_TEXT = {
  noteEditorTitle: 'メモ',
  noteEditorLabel: 'メモ({cell})',
  noteEditorInput: 'メモの文',
  noteEditorHint: '{key} で保存 · Esc でやめる',
  noteEditorReadOnlyHint: 'Esc で閉じる',
  noteEditorSave: '保存',
  noteEditorDelete: '削除',
  noteEditorClose: '閉じる',
} satisfies Partial<GridLocaleText>;

// 追加(1.20.0): 行単位の編集(editMode: 'row')と行の検査(validateRow)の機能(rowEdit)。行の下の帯のボタンと読み上げの名前・
//   エラーの無いときの文、まとめて書く操作で書かなかった行の案内。
export const DEFAULT_ROW_EDIT_LOCALE_TEXT = {
  rowEditSave: '保存',
  rowEditCancel: '取消',
  rowEditLabel: '行の編集',
  rowEditHint: '行を編集中',
  rowValidationSkipped: '{count} 行は検査を通らないため書きませんでした({message})',
  rowEditDiscarded: '編集中の行が表に見えなくなったため、保存していない直しを取り消しました',
} satisfies Partial<GridLocaleText>;

// 追加(1.21.0): 詳細フィルター(enableAdvancedFilter)の機能(advancedFilter)。チップと上部バーの要約の名前・チップのボタンの読み上げの名前と、条件の要約の文(フィルターの管理の一覧には出さない)。
export const DEFAULT_ADVANCED_FILTER_LOCALE_TEXT = {
  advancedFilterTitle: '詳細フィルター',
  advancedFilterChipName: '詳細',
  advancedFilterEdit: '詳細フィルターを編集',
  advancedFilterClear: '詳細フィルターを外す',
  advancedFilterCondition: '{column}: {condition}',
  advancedFilterNot: '{condition} ではない',
  conditionNotContains: '"{value}" を含まない',
} satisfies Partial<GridLocaleText>;

// 追加(1.21.0): 印刷(print)の機能。たくさんの行の確認・止めたときの案内・表の上の要約の行。
export const DEFAULT_PRINT_LOCALE_TEXT = {
  printConfirmTitle: '印刷の確認',
  printConfirmMessage: '{count} 行を印刷します。ページの数が多くなり、時間がかかることがあります。',
  printConfirmContinue: '印刷する',
  printConfirmCancel: 'やめる',
  printTooMany: '{count} 行は多すぎるため印刷できません(上限 {limit} 行)。絞り込むか、CSV で書き出してください。',
  printEmpty: '印刷する行がありません',
  printPreparing: '印刷の準備をしています…',
  printSummaryRows: '{count} 行',
  printSummaryFilter: '絞り込み: {summary}',
  printSummarySearch: '検索: "{text}"',
  printSummaryPrinted: '印刷 {date}',
  printSummarySeparator: '・',
  printUnloaded: '読み込んでいない {count} 行は入っていません',
} satisfies Partial<GridLocaleText>;

// スクロールの吹き出しとものさし(scrollHint の機能)
export const DEFAULT_SCROLL_HINT_LOCALE_TEXT = {
  scrollHintRow: '行 {row}',
  scrollHintJump: '行 {row} へ',
  scrollHintJumpSeparator: '・',
  scrollHintTenThousands: '{value}万',
} satisfies Partial<GridLocaleText>;

// セル内検索のバー(find の機能)
export const DEFAULT_FIND_LOCALE_TEXT = {
  findLabel: 'セル内検索',
  findPlaceholder: '検索',
  findInput: '検索文字列',
  findSearching: '検索中…',
  findNoResults: '0 件',
  findPrevious: '前のヒットへ',
  findPreviousHint: '前へ(Shift+Enter)',
  findNext: '次のヒットへ',
  findNextHint: '次へ(Enter)',
  findClose: '検索を閉じる',
  findCloseHint: '閉じる(Esc)',
} satisfies Partial<GridLocaleText>;

// 追加(1.12.0): 検索バーの置換の段(findReplace の機能)
export const DEFAULT_FIND_REPLACE_LOCALE_TEXT = {
  findReplaceShow: '置換の欄を開く',
  findReplaceHide: '置換の欄を閉じる',
  findReplaceToggleHint: '置換(Ctrl+H)',
  findReplacePlaceholder: '置換後',
  findReplaceInput: '置換後の文字',
  findReplace: '置換',
  findReplaceHint: '今の当たりを置換して次へ(Enter)',
  findReplaceAll: 'すべて置換',
  findInSelection: '選んだ範囲だけ',
  findReplacing: '置換中…',
  findReplaced: '{replaced} 件を置換しました',
  findReplacedSkipped: '{replaced} 件を置換、{skipped} 件は置換できないため飛ばしました',
  findReplaceNothing: '置換するものがありません',
  findReplaceCellSkipped: 'このセルは変更できないため飛ばしました',
  findReplaceCellUnsupported: 'この列は置換できないため飛ばしました',
  findReplaceCellNotOption: '候補に無い名前になるため飛ばしました',
  findReplaceCellInvalid: '入力の検査で断られたため飛ばしました({message})',
  findReplaceCellUnchanged: '置き換えても値が変わらないため飛ばしました',
  findInSelectionNeedsRange: '先に表で 2 つ以上のセルを選んでください',
  findReplaceInterrupted: '表が変わり続けたため置換をやめました(何も置換していません)',
} satisfies Partial<GridLocaleText>;

// フィルハンドル(fillHandle の機能)
export const DEFAULT_FILL_HANDLE_LOCALE_TEXT = {
  fillOptions: 'オートフィル オプション',
  fillOptionsCurrent: 'オートフィル オプション({kind})',
  fillSeries: '連続データ',
  fillCopy: 'セルのコピー',
} satisfies Partial<GridLocaleText>;

// サーバーの読み込み / 保存の失敗のバー(serverSide の機能)
export const DEFAULT_SERVER_SIDE_LOCALE_TEXT = {
  loadFailed: '行の取得に失敗しました({count} ブロック)',
  dismissLoadError: 'エラー通知を閉じる',
  saveFailed: '変更の保存に失敗しました({count} 行)。値を元に戻しました',
  dismissSaveError: '保存エラー通知を閉じる',
} satisfies Partial<GridLocaleText>;

// 追加(1.11.0): 時刻・日時・カレンダーの日付のエディタのカレンダー・時刻の一覧・時刻の入力欄の名前(dateTimeEditors の機能。
//   カレンダーの見出しやボタンの文言は列フィルターの日付と同じ calendar* = logic/localeTextPopups)
export const DEFAULT_DATE_TIME_EDITORS_LOCALE_TEXT = {
  dateEditorCalendar: '{column} のカレンダー',
  timeEditorList: '{column} の時刻',
  dateTimeEditorTime: '時刻',
} satisfies Partial<GridLocaleText>;

// 追加(1.15.0): ページ送り(pagination の機能)の下部バーの右の部品
export const DEFAULT_PAGINATION_LOCALE_TEXT = {
  paginationLabel: 'ページ',
  pageRange: '{from}–{to} / {total} 行',
  pageRangeEmpty: '0 行',
  previousPage: '前のページ',
  nextPage: '次のページ',
  goToPage: 'ページ {page}',
  pageOfPages: '{page} / {pageCount}',
  pageSizeLabel: '表示件数',
} satisfies Partial<GridLocaleText>;

// 追加(2.10.0 / カード表示 view="cards"): カードの一覧と標準の上のバーの文言(編集画面の文言は後から読む logic/localeTextCards.ts)。
export const DEFAULT_CARD_VIEW_LOCALE_TEXT = {
  cardOpen: '{title} の詳細を開く',
  cardSelect: '{title} を選択',
  cardUnsaved: '未保存 {count} 件',
} satisfies Partial<GridLocaleText>;