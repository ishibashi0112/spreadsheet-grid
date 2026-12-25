// 追加(2.9.0 / 2.8.0 の総点検 V2-03): 配列の中身を入れ替えます(同じ配列を持つ側へ伝えるため、参照は変えない)。
//   `push(...items)` は引数の数の上限(十数万件)を超えると RangeError になり、大きな貼り付けやフィルが止まっていました。
export const replaceArrayContents = <T,>(target: T[], items: readonly T[]): void => {
  target.length = items.length;
  for (let index = 0; index < items.length; index += 1) {
    target[index] = items[index];
  }
};