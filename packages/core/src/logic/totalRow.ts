// 追加(合計行 3A): 合計行(totalRow)の純粋ロジックです(React 非依存)。
//   - 列ごとの集計は GridColumn.aggFunc(行グルーピングと共通の組み込み集計 / カスタム関数)で決め、対象は
//     フィルター / ソート後のデータ行(order。ラベル行は含まない。グルーピング中は折りたたまれた行も含む)です。
//   - totalRow.values で列ごとに値を渡すと、その列は計算せずその値を出します(serverSide は計算せず values だけ)。
//   - 集計は rows / order / 列 / values で渡した列の集合が変わったときだけ行い、内容が同じなら前回の Map を
//     返します(合計行の memo を壊さないため。values の中身だけが変わったときは集計し直さず差し替えだけ)。
//   - 表示文字列: 文字列はそのまま、count は件数、それ以外は valueFormatter(row は undefined。グループ行と
//     同じ)です。count と formatter の無い列の数値は下部バーの集計(選択範囲の合計・平均・個数)と同じ書式
//     (浮動小数の誤差を丸め、小数は 4 桁まで、桁区切りあり)です。
//   変更(後から読む入口 2026-12-17): 集計する部分は logic/totalRowCompute へ分けました(ここは空の表・セルの文字・エクスポートの 1 行)。
import type { GridColumn, TotalRowCellKind } from '../model/gridTypes.unbound';
import type { GridLocaleText } from '../model/gridTypes.core';
import { DETAIL_TOGGLE_COLUMN_KEY } from './detailRow';
import { ROW_DRAG_HANDLE_COLUMN_KEY } from './rowReorder';
import { formatSelectionAggregateNumber } from './selectionAggregates';
import { valueText } from '../utils/valueText';

// 変更(英語対応): 合計行のラベルの既定は文言の表(localeText の totalRowLabel)へ移しました。

// 合計行 1 セルぶんの値と種別です(値のない列は Map に入りません)。
export type TotalRowCell = { value: unknown; kind: TotalRowCellKind };
export type TotalRowCells = ReadonlyMap<string, TotalRowCell>;

export const EMPTY_TOTAL_ROW_CELLS: TotalRowCells = new Map();

// 合計・カスタム・values 以外の集計は、値の前に種類を小さく出します。
// 変更(英語対応): 文言は文言の表から(localeText の totalAverage / totalMin / totalMax / totalCount)。
const TOTAL_ROW_CAPTION_KEYS = {
  avg: 'totalAverage',
  min: 'totalMin',
  max: 'totalMax',
  count: 'totalCount',
} as const satisfies Partial<Record<TotalRowCellKind, keyof GridLocaleText>>;

export type TotalRowCaptionLocaleText = Pick<GridLocaleText, 'totalAverage' | 'totalMin' | 'totalMax' | 'totalCount'>;

export const resolveTotalRowCaption = (kind: TotalRowCellKind, texts: TotalRowCaptionLocaleText): string | undefined => {
  const key = (TOTAL_ROW_CAPTION_KEYS as Partial<Record<TotalRowCellKind, keyof TotalRowCaptionLocaleText>>)[kind];
  return key === undefined ? undefined : texts[key];
};

// 数値の表示です。下部バーの集計と同じ書式(浮動小数の誤差を丸め、小数は 4 桁まで、桁区切りあり)で、合計行と
//   下部バーで同じ数が同じ見え方になるようにします。非有限値(values で渡した Infinity など)はそのまま。
export const formatTotalRowNumber = (value: number): string =>
  Number.isFinite(value) ? formatSelectionAggregateNumber(value) : String(value);

// 合計行のセルの表示文字列です。
export const formatTotalRowCellText = <T extends object>(column: GridColumn<T>, cell: TotalRowCell): string => {
  const { value, kind } = cell;
  if (value == null) {
    return '';
  }
  if (typeof value === 'string') {
    return value;
  }
  if (kind === 'count' && typeof value === 'number') {
    // 件数は列の valueFormatter(金額の書式など)を通しません。
    return formatTotalRowNumber(value);
  }
  if (column.valueFormatter) {
    // グループ行と同じく、合計行に元の行はないため row は undefined です。
    return column.valueFormatter({ value, row: undefined, column });
  }
  if (typeof value === 'number') {
    return formatTotalRowNumber(value);
  }
  return valueText(value);
};

// 見出し(label)を出す列です。行ドラッグ / 展開トグルの合成列を除いた先頭列で、その列に値があるときは null
//   (見出しは行番号の欄へ出す)。
export const resolveTotalRowLabelColumnKey = <T extends object>(
  columns: readonly GridColumn<T>[],
  cells: TotalRowCells,
): string | null => {
  const first = columns.find(
    (column) => column.key !== ROW_DRAG_HANDLE_COLUMN_KEY && column.key !== DETAIL_TOGGLE_COLUMN_KEY,
  );
  if (!first || cells.has(first.key)) {
    return null;
  }
  return first.key;
};

// エクスポート(includeTotalRow)の 1 行です(エクスポート列順)。見出しは先頭列に値がないときだけ先頭列へ置きます。
export const buildTotalRowExportLine = <T extends object>(
  columns: readonly GridColumn<T>[],
  cells: TotalRowCells,
  label: string,
): unknown[] => {
  const line: unknown[] = columns.map((column) => cells.get(column.key)?.value);
  if (columns.length > 0 && !cells.has(columns[0].key) && label !== '') {
    line[0] = label;
  }
  return line;
};