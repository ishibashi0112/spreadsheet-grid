// 追加(2.10.0 / カード表示 view="cards"): 同じ表をカードの一覧で見せ、押すと 1 件の編集画面を開く機能です(React 版の
//   features/cardView.ts と同じ)。一覧(CardViewLayer)はこの部品に入り、編集画面(view/CardForm)は CardFormHost が後から読みます。
//   無いときは view="cards" でも表のままです。
import { DEFAULT_CARD_VIEW_LOCALE_TEXT } from '@ishibashi0112/spreadsheet-grid-core/internal/logic/localeTextOptionalFeatures';
import { restoreGridFocusAfterCard } from '@ishibashi0112/spreadsheet-grid-core/internal/controllers/cardFocus';
import { handleCardKeyDown } from '@ishibashi0112/spreadsheet-grid-core/internal/logic/cardView';
import { CardFormHost } from '../view/CardFormHost';
import { CardViewLayer } from '../view/CardViewLayer';
import type { GridFeature, GridFeatureParts } from './types';

export const cardViewFeature = {
  CardViewLayer,
  CardFormHost,
  handleCardKeyDown,
  restoreGridFocusAfterCard,
  localeText: DEFAULT_CARD_VIEW_LOCALE_TEXT,
} satisfies GridFeatureParts<'cardView'> as unknown as GridFeature<'cardView'>;