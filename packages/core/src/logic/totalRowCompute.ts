// 追加(後から読む入口 2026-12-17): 合計行の値を集計する部分です。logic/totalRow から分けました。本体(空の表・エクスポートの
//   1 行・セルの文字)は totalRow だけを使い、集計する部分は機能の部品だけが読むので、後から読む入口 /lazy では合計行を書いた
//   表のときだけ読み込まれます(束ねる道具はファイルの単位で置き場所を決めるため)。
import type { GridAggFunc, GridColumn } from '../model/gridTypes.unbound';
import { getCellValue } from '../utils/permissions';
import { accumulateBuiltinAgg, createBuiltinAggAccumulator, finalizeBuiltinAgg, isBuiltinAggFuncName } from './aggregation';
import { isSyntheticColumnKey } from './detailRow';
import type { RowOrder } from './filtering';
import { type TotalRowCell, type TotalRowCells, EMPTY_TOTAL_ROW_CELLS } from './totalRow';

export type TotalRowInputs<T extends object> = {
  rows: readonly T[];
  // 集計対象のソース行 index の並び。null なら計算しません(serverSide。values の値だけを出す)。
  order: RowOrder | null;
  // 表示中の列(視覚順)。合成列(自動グループ列 / 展開トグル / 行ドラッグ)は対象外です。
  columns: readonly GridColumn<T>[];
  values: Readonly<Record<string, unknown>> | undefined;
};

const hasOwn = (record: Readonly<Record<string, unknown>>, key: string): boolean =>
  Object.prototype.hasOwnProperty.call(record, key);

// values で渡した列のうち、表示中の列に当たる key の並び(集計し直すかの判定に使う署名)。
const overrideSignature = <T extends object>(
  columns: readonly GridColumn<T>[],
  values: Readonly<Record<string, unknown>> | undefined,
): string => {
  if (!values) {
    return '';
  }
  const keys: string[] = [];
  for (const column of columns) {
    if (hasOwn(values, column.key)) {
      keys.push(column.key);
    }
  }
  return keys.join('\u0000');
};

// aggFunc の列を order の順に 1 パスで集計します(values で渡した列は除く)。
export const collectTotalRowAggregates = <T extends object>({
  rows,
  order,
  columns,
  values,
}: TotalRowInputs<T>): Map<string, TotalRowCell> => {
  const result = new Map<string, TotalRowCell>();
  if (order === null) {
    return result;
  }
  const builtinColumns: GridColumn<T>[] = [];
  const customColumns: GridColumn<T>[] = [];
  for (const column of columns) {
    if (isSyntheticColumnKey(column.key) || (values && hasOwn(values, column.key))) {
      continue;
    }
    if (typeof column.aggFunc === 'function') {
      customColumns.push(column);
    } else if (isBuiltinAggFuncName(column.aggFunc)) {
      builtinColumns.push(column);
    }
    // 不正な aggFunc 文字列はグループ行と同じく集計しません(空セル)。
  }
  const builtinCount = builtinColumns.length;
  const customCount = customColumns.length;
  if (builtinCount === 0 && customCount === 0) {
    return result;
  }
  const accumulators = builtinColumns.map(() => createBuiltinAggAccumulator());
  const customValues: unknown[][] = customColumns.map(() => []);
  const customRows: T[] = [];
  const orderLength = order.length;
  for (let pos = 0; pos < orderLength; pos += 1) {
    const row = rows[order[pos]];
    if (row === undefined) {
      continue;
    }
    for (let j = 0; j < builtinCount; j += 1) {
      accumulateBuiltinAgg(accumulators[j], getCellValue(row, builtinColumns[j]));
    }
    if (customCount > 0) {
      for (let j = 0; j < customCount; j += 1) {
        customValues[j].push(getCellValue(row, customColumns[j]));
      }
      customRows.push(row);
    }
  }
  builtinColumns.forEach((column, j) => {
    const name = column.aggFunc;
    if (isBuiltinAggFuncName(name)) {
      result.set(column.key, { value: finalizeBuiltinAgg(name, accumulators[j]), kind: name });
    }
  });
  customColumns.forEach((column, j) => {
    const value = (column.aggFunc as GridAggFunc<T>)({ values: customValues[j], rows: customRows, column });
    result.set(column.key, { value, kind: 'custom' });
  });
  return result;
};

const mergeTotalRowValues = <T extends object>(
  aggregates: ReadonlyMap<string, TotalRowCell>,
  columns: readonly GridColumn<T>[],
  values: Readonly<Record<string, unknown>> | undefined,
): Map<string, TotalRowCell> => {
  const merged = new Map(aggregates);
  if (values) {
    for (const column of columns) {
      if (!isSyntheticColumnKey(column.key) && hasOwn(values, column.key)) {
        merged.set(column.key, { value: values[column.key], kind: 'value' });
      }
    }
  }
  return merged;
};

// 集計 + values の合成です(メモ化なし。テストと 1 回きりの計算用)。
export const collectTotalRowCells = <T extends object>(inputs: TotalRowInputs<T>): TotalRowCells =>
  mergeTotalRowValues(collectTotalRowAggregates(inputs), inputs.columns, inputs.values);

export const totalRowCellsEqual = (a: TotalRowCells, b: TotalRowCells): boolean => {
  if (a === b) {
    return true;
  }
  if (a.size !== b.size) {
    return false;
  }
  for (const [key, cell] of a) {
    const other = b.get(key);
    if (!other || other.kind !== cell.kind || !Object.is(other.value, cell.value)) {
      return false;
    }
  }
  return true;
};

export type TotalRowCellsResolver<T extends object> = (inputs: TotalRowInputs<T>) => TotalRowCells;

// メモ化した解決です。rows / order / columns の参照と values の列の集合が同じなら集計し直さず、values の中身だけを
//   差し替えます。結果の内容が前回と同じなら前回の Map の参照を返します。
export const createTotalRowCellsResolver = <T extends object>(): TotalRowCellsResolver<T> => {
  let lastRows: readonly T[] | null = null;
  let lastOrder: RowOrder | null | undefined;
  let lastColumns: readonly GridColumn<T>[] | null = null;
  let lastSignature = '';
  let lastAggregates: ReadonlyMap<string, TotalRowCell> = EMPTY_TOTAL_ROW_CELLS;
  let lastResult: TotalRowCells = EMPTY_TOTAL_ROW_CELLS;
  return (inputs) => {
    const signature = overrideSignature(inputs.columns, inputs.values);
    if (
      inputs.rows !== lastRows ||
      inputs.order !== lastOrder ||
      inputs.columns !== lastColumns ||
      signature !== lastSignature
    ) {
      lastAggregates = collectTotalRowAggregates(inputs);
      lastRows = inputs.rows;
      lastOrder = inputs.order;
      lastColumns = inputs.columns;
      lastSignature = signature;
    }
    const next = mergeTotalRowValues(lastAggregates, inputs.columns, inputs.values);
    if (!totalRowCellsEqual(next, lastResult)) {
      lastResult = next;
    }
    return lastResult;
  };
};