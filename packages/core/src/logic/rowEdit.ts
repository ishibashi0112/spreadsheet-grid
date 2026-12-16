// 追加(1.20.0 / 行単位の編集 editMode: 'row' と行の検査 validateRow): 行の検査の読み方と、まとめて書く操作の行の検査の決まりです。
//   機能 rowEdit の部品(engine/rowEditController)だけが使います(本体には入れない = /lite の機能なしに入らない)。
//   - validateRow は「列のキー → 文」(文の無いキーは通った)か、行の全体の文を返します。文字の無い値(undefined / null / '' /
//     文の無いオブジェクト)は通った。
//   - 行の編集の保存は、出ているエラーがすべて無くなるまで保存しません(行のすべての欄を開いているので、どこを直すか見える)。
//   - まとめて書く操作(貼り付け・Delete・フィルハンドル・置換・Excel のキー・チェックボックス・setCellValues)とセル単位の確定は
//     「書いて新しく出たエラー」があるときだけその行を書きません。読み込んだ時点で直すところのある行(ほかの列が空など)でも、
//     関係のない列は書けます(書いた列のエラーは前から出ていても拒む = 書いた値が通らない)。
import type { GridColumn } from '../model/gridTypes.unbound';
import type { ServerSideCellEditInput } from './serverSideEdits';
import { getCellValue, setCellValue } from '../utils/permissions';

export type RowValidationErrors = {
  // 行の全体の文(validateRow が文字を返したとき)。
  row: string | null;
  // 列のキー → 文(validateRow が返した順)。
  fields: ReadonlyMap<string, string>;
};

const EMPTY_FIELDS: ReadonlyMap<string, string> = /* @__PURE__ */ new Map();

// validateRow の戻り値を読みます(通ったら null)。
export const readRowValidation = (result: unknown): RowValidationErrors | null => {
  if (typeof result === 'string') {
    return result === '' ? null : { row: result, fields: EMPTY_FIELDS };
  }
  if (result === null || typeof result !== 'object' || Array.isArray(result)) {
    return null;
  }
  const fields = new Map<string, string>();
  for (const [key, value] of Object.entries(result as Record<string, unknown>)) {
    if (typeof value === 'string' && value !== '') {
      fields.set(key, value);
    }
  }
  return fields.size === 0 ? null : { row: null, fields };
};

// 行の検査を呼んで読みます(validateRow の例外は外へ投げる = 利用側の誤りは隠さない)。
export const runRowValidation = <T,>(
  validateRow: ((row: T) => unknown) | undefined,
  row: T,
): RowValidationErrors | null => (validateRow === undefined ? null : readRowValidation(validateRow(row)));

// 2 つの検査の結果が同じか(打つたびに見直すとき、変わらなければ知らせない)。
export const isSameRowValidation = (a: RowValidationErrors | null, b: RowValidationErrors | null): boolean => {
  if (a === b) {
    return true;
  }
  if (a === null || b === null || a.row !== b.row || a.fields.size !== b.fields.size) {
    return false;
  }
  for (const [key, message] of a.fields) {
    if (b.fields.get(key) !== message) {
      return false;
    }
  }
  return true;
};

// 書いて新しく出たエラーの文です(無ければ null = 書いてよい)。
//   - 行の全体の文は、書く前に無かった(か違う文になった)ら拒む。
//   - 列の文は、書く前に無かった列か、書いた列なら拒む。
export const findNewRowValidationError = (
  before: RowValidationErrors | null,
  after: RowValidationErrors | null,
  writtenKeys: ReadonlySet<string>,
): string | null => {
  if (after === null) {
    return null;
  }
  if (after.row !== null && after.row !== before?.row) {
    return after.row;
  }
  for (const [key, message] of after.fields) {
    if (writtenKeys.has(key) || before?.fields.has(key) !== true) {
      return message;
    }
  }
  return null;
};

// 2 つの行で値の変わった列のキー(書いた列)。
export const collectWrittenKeys = <T extends object,>(
  before: T,
  after: T,
  columns: readonly GridColumn<T>[],
): Set<string> => {
  const keys = new Set<string>();
  for (const column of columns) {
    if (!Object.is(getCellValue(before, column), getCellValue(after, column))) {
      keys.add(column.key);
    }
  }
  return keys;
};

// 1 行の書き込みを行の検査にかけます(拒むならその文、書いてよいなら null)。書く前の行が無い(新しく足す行)ときは、出たエラーは
//   すべて新しい。
export const checkRowWrite = <T extends object,>(
  validateRow: (row: T) => unknown,
  before: T | undefined,
  after: T,
  columns: readonly GridColumn<T>[],
): string | null => {
  const afterErrors = runRowValidation(validateRow, after);
  if (afterErrors === null) {
    return null;
  }
  if (before === undefined) {
    return afterErrors.row ?? afterErrors.fields.values().next().value ?? null;
  }
  return findNewRowValidationError(runRowValidation(validateRow, before), afterErrors, collectWrittenKeys(before, after, columns));
};

export type RowWritesFilterResult<T> = {
  // 書く行(拒んだ行は前の行に戻す / 末尾に足した行は外す)。拒んだ行が無ければ渡した next そのもの。
  rows: T[];
  // 拒んだ行の数と、最初の文。
  rejected: number;
  message: string | null;
};

// まとめて書く操作の行の配列を行の検査にかけます(clientSide)。グリッドのセルの書き込み(行の数は同じか、貼り付けで末尾に足す)
//   だけが通る口なので、変わった行は同じ位置の行の書き換えとして見ます(行の数が減った = 行を消す操作は見ない)。
export const filterRowWritesByValidation = <T extends object,>(
  prev: readonly T[],
  next: T[],
  validateRow: (row: T) => unknown,
  columns: readonly GridColumn<T>[],
): RowWritesFilterResult<T> => {
  if (next.length < prev.length) {
    return { rows: next, rejected: 0, message: null };
  }
  let rows: T[] | null = null;
  let rejected = 0;
  let message: string | null = null;
  // 末尾に足した行のうち拒んだ行(後ろから外す)。
  const droppedTail: number[] = [];
  for (let index = 0; index < next.length; index += 1) {
    const after = next[index] as T;
    const before = index < prev.length ? prev[index] : undefined;
    if (before !== undefined && after === before) {
      continue;
    }
    const error = checkRowWrite(validateRow, before, after, columns);
    if (error === null) {
      continue;
    }
    rejected += 1;
    message ??= error;
    if (index < prev.length) {
      rows ??= [...next];
      rows[index] = prev[index] as T;
    } else {
      droppedTail.push(index);
    }
  }
  if (rejected === 0) {
    return { rows: next, rejected: 0, message: null };
  }
  let out = rows ?? [...next];
  if (droppedTail.length > 0) {
    const drop = new Set(droppedTail);
    out = out.filter((_row, index) => !drop.has(index));
  }
  return { rows: out, rejected, message };
};

export type ServerSideEditsFilterResult<T extends object> = {
  edits: ServerSideCellEditInput<T>[];
  rejected: number;
  message: string | null;
};

// serverSide の書き戻しの変更を行の検査にかけます(行ごとに、今の行へ変更を重ねた行を検査し、拒んだ行の変更は外す)。
export const filterServerSideEditsByValidation = <T extends object,>(
  edits: readonly ServerSideCellEditInput<T>[],
  getRow: (viewIndex: number) => T | undefined,
  validateRow: (row: T) => unknown,
  columns: readonly GridColumn<T>[],
): ServerSideEditsFilterResult<T> => {
  const byRow = new Map<number, ServerSideCellEditInput<T>[]>();
  for (const edit of edits) {
    const list = byRow.get(edit.viewIndex);
    if (list === undefined) {
      byRow.set(edit.viewIndex, [edit]);
    } else {
      list.push(edit);
    }
  }
  const rejectedRows = new Set<number>();
  let message: string | null = null;
  for (const [viewIndex, list] of byRow) {
    const before = getRow(viewIndex);
    if (before === undefined) {
      continue;
    }
    let after: T = before;
    for (const edit of list) {
      after = setCellValue(after, edit.column, edit.value);
    }
    const error = checkRowWrite(validateRow, before, after, columns);
    if (error !== null) {
      rejectedRows.add(viewIndex);
      message ??= error;
    }
  }
  if (rejectedRows.size === 0) {
    return { edits: edits as ServerSideCellEditInput<T>[], rejected: 0, message: null };
  }
  return {
    edits: edits.filter((edit) => !rejectedRows.has(edit.viewIndex)),
    rejected: rejectedRows.size,
    message,
  };
};