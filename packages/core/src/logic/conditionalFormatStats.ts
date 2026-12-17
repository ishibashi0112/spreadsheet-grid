// 追加(後から読む入口 2026-12-17): 条件付き書式の列ごとの最小・最大の型と、空の表です。logic/conditionalFormat から分けました。
//   本体の描画は空の表だけを使い、計算と描き方(conditionalFormat)は機能の部品だけが読むので、後から読む入口 /lazy では
//   条件付き書式を書いた表のときだけ読み込まれます(束ねる道具はファイルの単位で置き場所を決めるため)。

export type ConditionalFormatStats = { min: number; max: number };
export type ConditionalFormatStatsMap = ReadonlyMap<string, ConditionalFormatStats>;

export const EMPTY_CONDITIONAL_FORMAT_STATS: ConditionalFormatStatsMap = new Map();