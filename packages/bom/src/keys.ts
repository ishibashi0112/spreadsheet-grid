// 行のキーです。品番を上からつないだもの(TF-100/A100/P330)で、データを読み直しても同じ場所なら変わりません。
//   画面で開いている行・選んでいる行を覚えておくのに使えます。

// 品番に区切りの文字が入っていてもぶつからないように、JSON Pointer と同じやり方で逃がします。
const escapeCode = (code: string): string => code.replaceAll('~', '~0').replaceAll('/', '~1').replaceAll('#', '~2');

/** 同じ親の下の行にキーを付ける関数を作ります。同じ品番の 2 つ目からは `#2` を付けます。 */
export const createSiblingKeys = (parentKey: string | null): ((code: string) => string) => {
  const used = new Map<string, number>();
  return (code) => {
    const nth = (used.get(code) ?? 0) + 1;
    used.set(code, nth);
    return `${parentKey === null ? '' : `${parentKey}/`}${escapeCode(code)}${nth > 1 ? `#${nth}` : ''}`;
  };
};