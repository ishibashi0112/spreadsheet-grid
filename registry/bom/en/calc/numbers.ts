// Reading numbers, and rounding away floating point errors.

// Round to 12 significant digits so that 0.1 × 3 is not 0.30000000000000004 (plenty for quantities, and no error is left).
export const cleanNumber = (value: number): number => (Number.isInteger(value) ? value : Number(value.toPrecision(12)));

// Turns full-width letters, digits and symbols into half-width ones.
export const toHalfWidth = (text: string): string =>
  text.replace(/[\uff01-\uff5e]/g, (char) => String.fromCharCode(char.charCodeAt(0) - 0xfee0)).replace(/\u3000/g, ' ');

const PLAIN_NUMBER = /^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?/i;
const GROUPED_NUMBER = /^[+-]?\d{1,3}(?:,\d{3})+(?:\.\d+)?/;

// Turns a quantity or similar value into a number. Reads database decimals ("0.250"), thousands separators, full-width digits and trailing units ("4 pcs"); NaN when it cannot.
//   A comma that is not a thousands separator, as in "0,5", is not read, so that the digits are never misplaced.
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