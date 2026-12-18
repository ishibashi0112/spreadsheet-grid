// 追加(後から読む入口 2026-12-17): 集計で数値として数える値の読み方です。logic/aggregation から分けました(選択範囲の集計は
//   既定で入っている機能なので、後から読む入口 /lazy の最初の JS に組み込み集計の残り(グループ・合計行・ツリーが使う)を
//   入れないため)。

// 追加(audit L-10): 集計(グループ集計 / 合計行 / 選択範囲の集計)で数値として数える値を number へ変換します。
//   数えない値は undefined。数値の文字列は Number() の解釈(前後の空白は無視、'1e3' / '0x10' も数値)で、
//   ソート / 数値フィルターと揃えています。
export const toAggregatableNumber = (value: unknown): number | undefined => {
  let numeric: number;
  if (typeof value === 'number') {
    numeric = value;
  } else if (typeof value === 'string') {
    if (value.trim() === '') {
      return undefined;
    }
    numeric = Number(value);
  } else if (typeof value === 'bigint') {
    numeric = Number(value);
  } else {
    return undefined;
  }
  return Number.isFinite(numeric) ? numeric : undefined;
};