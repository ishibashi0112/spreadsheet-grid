// 列の名前・関数で書かれた「読む所」から、1 行の値を読みます。
import { failRead, type IssueLog } from '../issues';
import { toNumber } from '../numbers';
import type { BomField } from '../types';
import type { Entry } from '../graph';

/** 行から文字を読む関数。空・null・undefined は ''。 */
export type ReadText<T> = (row: T, index?: number) => string;
export type ReadEntry<T> = (row: T, index: number | undefined, isTop: boolean, code?: string) => Entry<T>;

const isObject = (value: unknown): value is object => typeof value === 'object' && value !== null;

/** 渡されたものが行の配列かを確かめます。 */
export function assertRows(rows: unknown): asserts rows is readonly object[] {
  if (!Array.isArray(rows)) {
    failRead('not-rows');
  }
  const bad = (rows as unknown[]).findIndex((row) => !isObject(row));
  if (bad >= 0) {
    failRead('not-a-row', { row: bad });
  }
}

export const readRaw = <T,>(field: BomField<T>, row: T): unknown => (typeof field === 'function' ? field(row) : row[field]);

const nameOf = <T,>(option: string, field: BomField<T>): string => (typeof field === 'function' ? option : `${option}(${field})`);

const toText = (raw: unknown, name: string, index: number | undefined): string => {
  if (raw == null) {
    return '';
  }
  const text = String(raw).trim();
  // { id, name } のようなオブジェクトを品番として読むと、全部が同じ品番になってしまいます。
  return text === '[object Object]' ? failRead('field-object', { row: index, values: [name] }) : text;
};

export const textReader = <T,>(option: string, field: BomField<T>): ReadText<T> => {
  const name = nameOf(option, field);
  return (row, index) => toText(readRaw(field, row), name, index);
};
const optionalText = <T,>(option: string, field: BomField<T> | undefined): ((row: T, index?: number) => string | undefined) => {
  const read = field === undefined ? undefined : textReader(option, field);
  return (row, index) => read?.(row, index) || undefined;
};

/** 列の名前の書き間違いを見つけます(どの行にもその列が無い)。そのまま読むと、すべて空の値として通ってしまうためです。 */
export const assertColumns = <T extends object>(rows: readonly T[], fields: Record<string, BomField<T> | undefined>): void => {
  if (rows.length === 0) {
    return;
  }
  for (const [option, field] of Object.entries(fields)) {
    if (typeof field === 'string' && !rows.some((row) => field in row)) {
      failRead('field-missing', { values: [option, field, Object.keys(rows[0] as T).join(', ')] });
    }
  }
};

export type EntryFields<T> = {
  code?: BomField<T> | undefined;
  qty?: BomField<T> | undefined;
  pos?: BomField<T> | undefined;
  replaces?: BomField<T> | undefined;
  hasMore?: BomField<T> | undefined;
};

/** 1 行を明細として読む関数を作ります。`isTop` は一番上の行か(製品の行は員数が空でよい)、`code` は列以外から決めた品番。 */
export const entryReader = <T,>(fields: EntryFields<T>, log: IssueLog): ReadEntry<T> => {
  const readCode = optionalText('code', fields.code);
  const readPos = optionalText('pos', fields.pos);
  const readReplaces = optionalText('replaces', fields.replaces);
  const { qty: qtyField, hasMore: moreField } = fields;

  const readQty = (row: T, index: number | undefined, isTop: boolean): number => {
    if (qtyField === undefined) {
      return 1;
    }
    const raw = readRaw(qtyField, row);
    if (raw == null || (typeof raw === 'string' && raw.trim() === '')) {
      if (!isTop) {
        log.add('qty-empty', { row: index });
      }
      return 1;
    }
    const qty = toNumber(raw);
    if (Number.isNaN(qty)) {
      log.add('qty-unreadable', { row: index, values: [String(raw)] });
      return 1;
    }
    return qty;
  };

  return (row: T, index: number | undefined, isTop: boolean, code = readCode(row, index) ?? ''): Entry<T> => {
    if (code === '') {
      log.add('code-empty', { row: index });
    }
    return {
      code,
      qty: readQty(row, index, isTop),
      pos: readPos(row, index),
      replaces: readReplaces(row, index),
      hasMore: moreField !== undefined && isMarked(readRaw(moreField, row)),
      data: row,
    };
  };
};

// 印の列の値(true / 1 / "1" / "Y" など)。データベースの真偽値は文字や数で届くことがあるため、「無い」と読める値だけを外します。
const isMarked = (value: unknown): boolean =>
  typeof value === 'string' ? !/^(?:|0|false|f|no|n|off)$/i.test(value.trim()) : Boolean(value);