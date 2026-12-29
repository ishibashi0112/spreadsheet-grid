// 数の読み方と、小数の誤差の丸めです。

// 0.1 × 3 が 0.30000000000000004 にならないように、有効 12 桁で丸めます(員数の計算には十分で、誤差は残りません)。
export const cleanNumber = (value: number): number => (Number.isInteger(value) ? value : Number(value.toPrecision(12)));

// 全角の英数字と記号を半角にします。
export const toHalfWidth = (text: string): string =>
  text.replace(/[\uff01-\uff5e]/g, (char) => String.fromCharCode(char.charCodeAt(0) - 0xfee0)).replace(/\u3000/g, ' ');

const PLAIN_NUMBER = /^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?/i;
const GROUPED_NUMBER = /^[+-]?\d{1,3}(?:,\d{3})+(?:\.\d+)?/;

// 員数などの値を数にします。データベースの小数("0.250")・3 桁区切り・全角・後ろの単位("4 個")を読み、読めなければ NaN です。
//   「0,5」のように 3 桁区切りの形ではないコンマは、桁を取り違えないように読みません。
export const toNumber = (value: unknown): number => {
  if (typeof value === 'number') {
    return Number.isFinite(value) ? value : NaN;
  }
  if (typeof value === 'bigint') {
    return Number(value);
  }
  if (value == null || typeof value === 'boolean' || value instanceof Date) {
    return NaN;
  }
  const text = toHalfWidth(String(value)).trim();
  const head = GROUPED_NUMBER.exec(text)?.[0] ?? PLAIN_NUMBER.exec(text)?.[0];
  if (head === undefined || /[\d.,/]/.test(text.slice(head.length))) {
    return NaN;
  }
  return Number(head.replaceAll(',', ''));
};