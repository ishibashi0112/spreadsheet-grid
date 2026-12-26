// 試作(カード表示 view="cards" 2026-12-26): 同じ表をカードの一覧で見せ、押すと 1 件の編集画面を開く機能です。
import { CardFormHost } from '../view/CardFormHost';
import { CardViewLayer } from '../view/CardViewLayer';
import type { GridFeature, GridFeatureParts } from './types';

export const cardViewFeature = { CardViewLayer, CardFormHost } satisfies GridFeatureParts<'cardView'> as unknown as GridFeature<'cardView'>;
