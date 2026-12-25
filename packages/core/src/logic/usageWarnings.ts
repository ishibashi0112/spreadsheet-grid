// 追加(2.9.0 / 2.8.0 の総点検「より良くできる所」3・A1-04): 起こりやすいまちがった使い方を、開発時だけ 1 回ずつ知らせます。
//   表は落とさずに動き続けるので、知らせが無いと「なぜか古い行が残る」「いつも編集できる」のように原因の分からない形で出ていました。
//   呼ぶ側は `if (process.env.NODE_ENV !== 'production')` で囲みます(本番の JS に文言を入れない)。
import type { GridRowKey } from '../model/gridTypes.unbound';

const warned = /* @__PURE__ */ new Set<string>();

const warnOnce = (id: string, ja: string, en: string): void => {
  if (warned.has(id)) {
    return;
  }
  warned.add(id);
  console.warn(`[spreadsheet-grid] ${ja}\n[spreadsheet-grid] ${en}`);
};

// テスト用: 出した警告の控えを消します。
export const resetUsageWarnings = (): void => {
  warned.clear();
};

// 行のキーの重なりを調べる行の数の上限です(行の多い表の開発を遅くしない)。
const KEY_CHECK_LIMIT = 10_000;

// 追加(A1-04): 行のキーが重なっていれば知らせます。
export const warnDuplicateRowKeys = <T,>(
  rows: readonly T[],
  rowKeyGetter: ((row: T, index: number) => unknown) | undefined,
): void => {
  if (rowKeyGetter === undefined || warned.has('duplicateRowKey')) {
    return;
  }
  const seen = new Map<unknown, number>();
  const length = Math.min(rows.length, KEY_CHECK_LIMIT);
  for (let index = 0; index < length; index += 1) {
    const row = rows[index];
    // 中身の無い行(型の上では渡せない)は、キーを読めないので飛ばします。
    if (row === null || row === undefined) {
      continue;
    }
    const key = rowKeyGetter(row, index);
    const first = seen.get(key);
    if (first !== undefined) {
      warnOnce(
        'duplicateRowKey',
        `行のキーが重なっています(${first + 1} 行目と ${index + 1} 行目がどちらも \`${String(key)}\`)。古い行の表示が残る・選択や編集が` +
          '別の行に付くことがあります。rowKeyGetter は行ごとに違う、変わらない値を返してください。',
        `Duplicate row key: rows ${first + 1} and ${index + 1} both return \`${String(key)}\`. Stale rows can stay on screen, and selection or edits ` +
          'can attach to another row. rowKeyGetter must return a unique, stable value for each row.',
      );
      return;
    }
    seen.set(key, index);
  }
};

const isPromiseLike = (value: unknown): boolean =>
  typeof value === 'object' && value !== null && typeof (value as { then?: unknown }).then === 'function';

// 真偽をその場で返す関数(canEditCell / validate)が Promise を返したとき。
export const warnAsyncResult = (name: 'canEditCell' | 'validate', result: unknown): void => {
  if (!isPromiseLike(result)) {
    return;
  }
  const [ja, en] =
    name === 'canEditCell'
      ? ['いつも「編集できる」になります', 'so every cell counts as editable']
      : ['いつも「正しくない値」になります', 'so every value counts as invalid'];
  warnOnce(
    `async:${name}`,
    `\`${name}\` が Promise を返しました。結果を待たないので、${ja}。async を外し、その場で答えを返してください(サーバーに` +
      '聞く検査は onRowsChange の後に行う)。',
    `\`${name}\` returned a Promise. The grid does not wait for it, ${en}. Drop async and return the answer right away ` +
      '(run server-side checks after onRowsChange).',
  );
};

// updateRows が返した rows の並びが、送った updates と違うとき。
export const warnServerRowOrder = (sent: GridRowKey, returned: unknown): void => {
  warnOnce(
    'serverRowOrder',
    `updateRows が返した rows の並びが、受け取った updates と違います(\`${String(sent)}\` の位置に \`${String(returned)}\` の行)。別の行の` +
      '中身が表に出ます。updates と同じ順で返すか、rows を返さないでください。',
    `updateRows returned rows in a different order from updates (row \`${String(returned)}\` where \`${String(sent)}\` was expected), so the grid ` +
      'shows another row there. Return the rows in the same order as updates, or omit rows.',
  );
};