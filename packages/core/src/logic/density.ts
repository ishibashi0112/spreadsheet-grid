// 追加(Solid 版 段階 0-4): density プリセットごとの既定の寸法です(React 版の GridShell.tsx の DENSITY_DIMENSIONS を移設。
//   Solid 版と共用)。明示した rowHeight / headerHeight の prop が常に優先します。'standard' は従来の既定(36 / 40)と同じ値です。
//   CSS 側の寸法トークンの切り替えは styles.css の ssg-root--density-* の修飾子。
import type { GridDensity } from '../model/gridTypes.unbound';

declare const process: { env: { NODE_ENV?: string } };

export const GRID_DENSITY_DIMENSIONS: Readonly<Record<GridDensity, { rowHeight: number; headerHeight: number }>> = {
  compact: { rowHeight: 28, headerHeight: 32 },
  standard: { rowHeight: 36, headerHeight: 40 },
  comfortable: { rowHeight: 44, headerHeight: 48 },
};

// 追加(2.9.0 / 2.8.0 の総点検 A1-12): 幅・高さの設定が使えない数(書き忘れの undefined、計算の間違いの NaN、負の数)だと、行や列が
//   1 つも見えなくなっていました。そのときは既定の大きさで描き、開発時だけ 1 回知らせます。
const warnedDimensions = new Set<string>();

// 0 は、列見出しや列を隠す書き方として通します(行の高さの 0 だけは描けない)。
const isUsableDimension = (value: unknown): value is number =>
  typeof value === 'number' && Number.isFinite(value) && value >= 0;

const warnDimension = (name: string, value: unknown, fallback: number): void => {
  if (process.env.NODE_ENV === 'production' || warnedDimensions.has(name)) {
    return;
  }
  warnedDimensions.add(name);
  console.warn(
    `[spreadsheet-grid] ${name} は正の数で書いてください(受け取った値: ${String(value)})。既定の ${fallback}px で描きます。\n` +
      `[spreadsheet-grid] ${name} must be a positive number (received: ${String(value)}). Rendering with the default ${fallback}px.`,
  );
};

// rowHeight / headerHeight の解決(省略・null は density の既定)。
export const resolveGridDimension = (
  name: 'rowHeight' | 'headerHeight',
  value: number | null | undefined,
  density: GridDensity,
): number => {
  const fallback = (GRID_DENSITY_DIMENSIONS[density] ?? GRID_DENSITY_DIMENSIONS.standard)[name];
  if (value == null) {
    return fallback;
  }
  if (isUsableDimension(value) && (name === 'headerHeight' || value > 0)) {
    return value;
  }
  warnDimension(name, value, fallback);
  return fallback;
};

const DEFAULT_COLUMN_WIDTH = 120;

// 幅が壊れている列だけ既定の幅の写しにします。壊れた列が無ければ渡した配列のまま(参照も同じ)。
export const withUsableColumnWidths = <C extends { key: string; width: number }>(columns: C[]): C[] => {
  if (columns.every((column) => isUsableDimension(column.width))) {
    return columns;
  }
  return columns.map((column) => {
    if (isUsableDimension(column.width)) {
      return column;
    }
    warnDimension(`columns[\`${column.key}\`].width`, column.width, DEFAULT_COLUMN_WIDTH);
    return { ...column, width: DEFAULT_COLUMN_WIDTH };
  });
};