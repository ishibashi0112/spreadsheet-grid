// 追加(2.10.0 / カード表示): カードの高さです。表の本体(シェル)が読むのはこれだけなので、一覧の決まり(logic/cardView)とは別の
//   ファイルに置きます(同じファイルだと、/lazy のカードを使わない表が一覧の決まりと変更の追跡まで最初に読む)。
export const DEFAULT_CARD_HEIGHT = 76;
// 表の本体の行の高さと同じ下限(押せる大きさ)。
export const MIN_CARD_HEIGHT = 44;

export const resolveCardHeight = (cardHeight: number | undefined): number =>
  cardHeight !== undefined && Number.isFinite(cardHeight) ? Math.max(Math.round(cardHeight), MIN_CARD_HEIGHT) : DEFAULT_CARD_HEIGHT;