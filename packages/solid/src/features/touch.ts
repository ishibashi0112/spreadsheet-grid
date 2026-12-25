// 追加(2.10.0 / タッチ操作 touch): スマホやタブレットの指の操作(範囲のつまみ・長押しのメニュー・フィルのつまみ)の
//   機能です(React 版の features/touch.ts と同じ)。ここにあるのは、指で触れる端末でだけ中身(view/TouchLayer と
//   core の touch*)を読む小さな部品です。長押しのメニューは contextMenu と standardContextMenu、フィルのつまみは
//   fillHandle の機能を使います。
import { DEFAULT_TOUCH_LOCALE_TEXT } from '@ishibashi0112/spreadsheet-grid-core/internal/logic/localeTextOptionalFeatures';
import { TouchHost } from '../view/TouchHost';
import type { GridFeature, GridFeatureParts } from './types';

export const touchFeature = {
  localeText: DEFAULT_TOUCH_LOCALE_TEXT,
  TouchHost,
} satisfies GridFeatureParts<'touch'> as unknown as GridFeature<'touch'>;