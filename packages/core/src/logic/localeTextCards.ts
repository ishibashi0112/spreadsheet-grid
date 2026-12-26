// 追加(2.10.0 / カード表示 view="cards"): 1 件の編集画面の文言の既定(日本語)です。編集画面は初めて開いたときに後から読むので、
//   文言も後から読む側に置きます(localeTextTouch.ts と同じ分け方)。一覧の文言は localeTextOptionalFeatures.ts。
import type { GridLocaleText } from '../model/gridTypes.core';
import type { FeatureLocaleText, ResolvedGridLocaleText } from './localeText';

export const DEFAULT_CARD_FORM_LOCALE_TEXT = {
  cardFormLabel: '{title} の編集',
  cardBack: '一覧',
  cardPosition: '{index} / {count}',
  cardPrevious: '前へ',
  cardNext: '次へ',
  cardToList: '一覧へ',
  cardSavePrevious: '保存して前へ',
  cardSaveNext: '保存して次へ',
  cardSaveToList: '保存して一覧へ',
  cardSaveOpen: '保存して開く',
  cardUnsavedTitle: '保存していない変更が {count} 件あります',
  cardDiscard: '変更を捨てる',
  cardKeepEditing: '続けて直す',
  cardFilteredOut: 'この行は今の絞り込みから外れました',
  cardRowGone: 'この行は表から無くなりました。保存できません',
  cardSaveFailed: '{title} をサーバーに保存できませんでした',
  cardFailedOpen: '開いて直す',
  cardSaveWaiting: '読み込みが終わったら保存します',
  cardLoadFailed: 'データを読み込めませんでした',
  cardFieldsReverted: '書けなくなった欄を元の値に戻しました: {columns}',
  cardOn: 'はい',
  cardOff: 'いいえ',
  cardEmpty: '—',
  cardPickSearch: '検索',
  cardPickFreeText: '「{text}」を使う',
  cardPickDone: '完了',
  cardPickBack: '戻る',
  cardPickLoading: '候補を取得中…',
  cardPickFailed: '候補を読み込めませんでした',
  cardPickNoMatch: '一致する候補がありません',
} satisfies Partial<GridLocaleText>;

export type CardFormLocaleText = FeatureLocaleText<typeof DEFAULT_CARD_FORM_LOCALE_TEXT>;

// グリッドの文言(渡された localeText を重ねたもの)に、編集画面だけの文言を既定で埋めます。
export const resolveCardFormLocaleText = <D extends ResolvedGridLocaleText>(texts: D): D & CardFormLocaleText => ({
  ...DEFAULT_CARD_FORM_LOCALE_TEXT,
  ...texts,
});