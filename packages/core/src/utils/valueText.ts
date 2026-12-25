// 追加(2.8.1 / 2.8.0 の総点検 A1-02): セルの値を文字・数にする共通の口です。文字にできない値(`Object.create(null)` や、toString が
//   投げるオブジェクト)があると、String() / Number() の例外で表ごと画面が落ちていました。その値は Object の既定の文字
//   (`[object Object]`)・NaN として扱います。
export const valueText = (value: unknown): string => {
  if (typeof value === 'string') {
    return value;
  }
  if (value === null || value === undefined) {
    return '';
  }
  try {
    return String(value);
  } catch {
    return Object.prototype.toString.call(value);
  }
};

export const valueNumber = (value: unknown): number => {
  try {
    return Number(value);
  } catch {
    return Number.NaN;
  }
};