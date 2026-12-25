// 追加(2.7.0): 値がオブジェクトのセル({ id, name } など)を、文字や数で上書きしない守りです(React 非依存)。
//   貼り付け・エディタの確定・フィル・Ctrl+D / Ctrl+R・Ctrl+; などの人の書き込みは、すべて logic/validation の decideCellWrite を
//   通るので、そこで判定します(setCellValues と AI の道具は 2.6.0 から logic/cellValueWrites で同じ判定をしている)。
//   - 今の値がオブジェクト(配列を含む。Date は日付の列の値なので数えない)で、書いた後の値がオブジェクトでなくなるときに止めます。
//     パーサの有無ではなく書いた後の値で見ます(setValue の中で文字を読む列もあるため)。空にする書き込み(Delete)は止めません。
//   - 文字で持ってよい列は、parseClipboardValue がその文字を文字のまま返す(`parseClipboardValue: (text) => text`)ことで示します。
//     パーサがオブジェクトを返す列へ、ほかの列の値を写して文字が入る(Ctrl+R)のは止めます。
//   - 複数選択の列は、値を配列でも区切りの文字でも読むので対象外です。
import type { GridColumn } from '../model/gridTypes.unbound';
import { getCellValue } from '../utils/permissions';
import { resolveColumnEditor } from './columnEditor';
import { isMultiSelectEditor } from './multiSelect';
import { valueText } from '../utils/valueText';

// process.env.NODE_ENV はビルド時に利用側が置き換えます(開発時だけの知らせ)。
declare const process: { env: { NODE_ENV?: string } };

// 文字・数・真偽など、オブジェクトでない値(空は数えない)。
const isPlainValue = (value: unknown): boolean => value != null && value !== '' && typeof value !== 'object';

// このセルへの書き込みが入る所の値: setValue の列は getValue で読んだ値、ほかは行の key の値(setValue の無い列は、getValue が
//   名前などを返していても row[key] へ書くため。getValue の値だけを見ると、下にあるオブジェクトが文字に置き換わる)。
const readStored = <T extends object,>(column: GridColumn<T>, row: T): unknown =>
  column.setValue ? getCellValue(row, column) : row[column.key as keyof T];

// 値の作りのいちばん元(ふつうのオブジェクトなら Object.prototype。iframe など別の realm の値はその realm のもの)。
const rootPrototype = (value: object): object | null => {
  let root: object | null = Object.getPrototypeOf(value);
  for (let next = root; next !== null; next = Object.getPrototypeOf(next)) {
    root = next;
  }
  return root;
};

// 追加(2.7.1 / 総点検 U1-04): 中身の無い配列とオブジェクト(`[]` / `{}`)。消える中身が無いので守りません。
const isHollow = (value: object): boolean =>
  Array.isArray(value)
    ? value.length === 0
    : Object.getPrototypeOf(value) === rootPrototype(value) && Reflect.ownKeys(value).length === 0;

// 自分の文字の形を持つ値(toString を書いたクラス = Decimal / Dayjs など)か。数や日付のエディタで打ち替える使い方があるので、
//   書き込みは止めません(文字にすると中身が消えるのは、ただのオブジェクトと配列)。
//   変更(2.7.1 / 総点検 FX-01): 別の realm で作られたただのオブジェクトの toString も「自分の」と数えません。
const hasOwnText = (value: object): boolean => {
  const { toString: toText } = value as { toString?: unknown };
  return !Array.isArray(value) && toText !== undefined && toText !== (rootPrototype(value) as { toString?: unknown } | null)?.toString;
};

/** 文字や数で上書きすると中身が消える値か(`Date`・自分の文字の形を持つクラスの値・中身の無い配列とオブジェクトは数えない)。 */
export const isFragileObject = (value: unknown): boolean =>
  typeof value === 'object' && value !== null && !(value instanceof Date) && !isHollow(value) && !hasOwnText(value);

/** オブジェクトの値のセルが、この書き込みで文字や数に変わってしまうか(空にする書き込みは数えない)。 */
export const losesObjectValue = <T extends object,>(column: GridColumn<T>, row: T, nextValue: unknown): boolean => {
  return (
    isPlainValue(nextValue) &&
    isFragileObject(readStored(column, row)) &&
    isPlainValue(column.setValue ? getCellValue(column.setValue(row, nextValue as T[keyof T] | string), column) : nextValue)
  );
};

const OBJECT_TEXT = '[object Object]';

let warnedColumns: Set<string> | null = null;
// 止めたことと直し方を、開発時に列ごとに 1 回だけ知らせます。
const warnBlocked = (key: string): void => {
  if (warnedColumns?.has(key)) {
    return;
  }
  (warnedColumns ??= new Set()).add(key);
  console.warn(
    `[spreadsheet-grid] 列 \`${key}\` の値はオブジェクトなので、文字や数での上書きを止めました。文字からオブジェクトを作る ` +
      '`setValue` か `parseClipboardValue` を書いてください(編集させないなら `editable: false`、文字のまま入れてよいなら ' +
      '`parseClipboardValue: (text) => text`)。\n' +
      `[spreadsheet-grid] The values of column \`${key}\` are objects, so overwriting one with plain text or a number was blocked. ` +
      'Give the column a `setValue` or `parseClipboardValue` that makes an object from text (or `editable: false` to prevent editing, ' +
      'or `parseClipboardValue: (text) => text` to accept plain text).',
  );
};

/** 文字や数のセルへ、ほかの列のオブジェクトの値がそのまま入ってしまうか(空のセルと、配列を値に持つ列は数えない)。 */
export const bringsObjectIntoText = <T extends object,>(column: GridColumn<T>, row: T, nextValue: unknown): boolean =>
  !column.setValue && !Array.isArray(nextValue) && isFragileObject(nextValue) && isPlainValue(readStored(column, row));

/** 人の書き込みで止めるか。 */
export const blocksObjectOverwrite = <T extends object,>(column: GridColumn<T>, row: T, nextValue: unknown): boolean => {
  // 文字の形の無いオブジェクトのセルをコピーした文字は、空のセルやほかの列へ入れても意味が無く、画面からも気づけないので書きません。
  //   変更(2.7.1 / 総点検 C1-02): 複数選択の列では、読んだ値の配列の中に入ります。
  if (nextValue === OBJECT_TEXT || (Array.isArray(nextValue) && nextValue.includes(OBJECT_TEXT))) {
    return true;
  }
  if (
    !losesObjectValue(column, row, nextValue) ||
    isMultiSelectEditor(resolveColumnEditor(column, row)) ||
    isPlainValue(column.parseClipboardValue?.(valueText(nextValue), row))
  ) {
    return false;
  }
  if (process.env.NODE_ENV !== 'production') {
    warnBlocked(column.key);
  }
  return true;
};