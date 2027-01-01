// Reads the values of a row from the places given as column names or functions.
import { failRead, type IssueLog } from '../issues';
import { toNumber } from '../numbers';
import type { BomField } from '../types';
import type { Entry } from '../graph';

/** Reads text from a row. Empty, null and undefined become ''. */
export type ReadText<T> = (row: T, index?: number) => string;
export type ReadEntry<T> = (row: T, index: number | undefined, isTop: boolean, code?: string) => Entry<T>;

const isObject = (value: unknown): value is object => typeof value === 'object' && value !== null;

/** Checks that the value is an array of rows. */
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
  // Reading an object such as { id, name } as a part number would give every row the same number.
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

/** Finds misspelled column names (a column that no row has). Otherwise every value would silently be empty. */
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

/** Creates a function that reads a row as a line. `isTop` is whether it is a top row (a product row may leave the quantity empty), `code` a part number found outside the columns. */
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

// Reads a flag column (true / 1 / "1" / "Y" and so on). Databases may send booleans as text or numbers, so only values that clearly mean "no" are left out.
const isMarked = (value: unknown): boolean =>
  typeof value === 'string' ? !/^(?:|0|false|f|no|n|off)$/i.test(value.trim()) : Boolean(value);