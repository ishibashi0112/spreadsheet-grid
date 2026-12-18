// 大きさの基準を測るためだけの代役(グリッドを入れない)。
export const SpreadsheetGrid = (_props: unknown) => null;
export const preloadGridFeatures = async (_names?: readonly string[]): Promise<void> => {};
export const preloadGridPopups = async (): Promise<void> => {};
export type { GridColumn, GridColumnGroup, GridCellNote, GridRangeDecoration, SpreadsheetGridHandle } from '@ishibashi0112/spreadsheet-grid/lazy';
export const ENTRY: 'lazy' | 'full' = 'lazy';
