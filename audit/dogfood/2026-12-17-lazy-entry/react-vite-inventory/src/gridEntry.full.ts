// 全部入りの入口(GRID_ENTRY=full のとき)。比べるためだけのもの。
export { SpreadsheetGrid, preloadGridPopups } from '@ishibashi0112/spreadsheet-grid';
export type {
  GridColumn,
  GridColumnGroup,
  GridCellNote,
  GridRangeDecoration,
  SpreadsheetGridHandle,
} from '@ishibashi0112/spreadsheet-grid';
export type { GridFeatureName } from '@ishibashi0112/spreadsheet-grid/lite';
// 全部入りには preloadGridFeatures が無いので何もしない代役
export const preloadGridFeatures = async (_names?: readonly string[]): Promise<void> => {};
export const ENTRY: 'lazy' | 'full' = 'full';
