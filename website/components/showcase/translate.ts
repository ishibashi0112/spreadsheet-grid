import type { Lang } from '@/lib/i18n';

// 見本の表の中の言葉を英語にする小さな道具。部品ごとに「日本語 → 英語」の表を渡すと、言語ごとに同じ関数を返す
// (useMemo の依存に置けるように、呼ぶたびに作らない)。表に無い言葉はそのまま返す。
export type Translate = (text: string) => string;

const same: Translate = (text) => text;

export function makeTranslate(english: Record<string, string>): (lang: Lang | undefined) => Translate {
  const toEnglish: Translate = (text) => english[text] ?? text;
  return (lang) => (lang === 'en' ? toEnglish : same);
}