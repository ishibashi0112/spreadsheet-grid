// /lazy の入口(既定)。vite.config.ts の alias `@app/grid` がこのファイルを指す。
export { SpreadsheetGrid, preloadGridFeatures, preloadGridPopups } from '@ishibashi0112/spreadsheet-grid/lazy';
export type {
  GridColumn,
  GridColumnGroup,
  GridCellNote,
  GridRangeDecoration,
  SpreadsheetGridHandle,
  GridFeatureName,
} from '@ishibashi0112/spreadsheet-grid/lazy';
export const ENTRY: 'lazy' | 'full' = 'lazy';
