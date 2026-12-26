// 追加(2.10.0 / タッチ操作 touch): セルの長押しで開くバーとシートの文言の既定(日本語)です。指で触れる端末だけが後から
//   読む部品(view/TouchLayer)からだけ読み込むので、初期 JS には入りません(localeTextPopups.ts と同じ分け方)。
//   切り取り・コピー・貼り付けの文字は、右クリックの標準の項目と同じ contextMenu*(本体)を使います。
import type { GridLocaleText } from '../model/gridTypes.core';
import type { FeatureLocaleText, ResolvedGridLocaleText } from './localeText';

export const DEFAULT_TOUCH_LOCALE_TEXT = {
  touchClear: '消す',
  touchMore: 'ほかの操作',
  touchUndo: '元に戻す',
  touchRedo: 'やり直す',
  touchClose: '閉じる',
  touchEmptyCell: '空のセル',
  touchSelectedCells: '{count} セルを選択中',
  touchRow: '{row} 行目',
  touchRows: '{first}〜{last} 行目',
  touchColumns: '{first}〜{last}',
  touchPosition: '{columns} ・ {rows}',
  touchPasteFailed: 'クリップボードを読めませんでした。ブラウザの許可を確かめてください',
} satisfies Partial<GridLocaleText>;

export type TouchLocaleText = FeatureLocaleText<typeof DEFAULT_TOUCH_LOCALE_TEXT>;

// グリッドの文言(渡された localeText を重ねたもの)に、タッチ操作だけの文言を既定で埋めます。
export const resolveTouchLocaleText = <D extends ResolvedGridLocaleText>(texts: D): D & TouchLocaleText => ({
  ...DEFAULT_TOUCH_LOCALE_TEXT,
  ...texts,
});