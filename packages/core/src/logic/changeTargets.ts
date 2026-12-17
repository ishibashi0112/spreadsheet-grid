// 変更(後から読む入口 2026-12-17): 変更を回る所を集める collectChangeTargets です(logic/changeNavigation から移した。
//   差分の表示の機能だけが使い、変更の追跡の判定(logic/changeTracking)を読むので、本体が使う回り方の関数と分けました)。
import type { GridColumn, GridRowKey, RowModel } from '../model/gridTypes.unbound';
import type { ChangeTarget } from './changeNavigation';
import { isUnsavedCell, type UnsavedCells } from './changeTracking';

export type ChangeTargetSource = {
  getUnsavedCells: (rowKey: GridRowKey) => UnsavedCells | undefined;
  isAddedRow: (rowKey: GridRowKey) => boolean;
};

export const collectChangeTargets = <T extends object,>(
  rowModel: RowModel<T>,
  orderedColumns: readonly GridColumn<T>[],
  source: ChangeTargetSource,
): ChangeTarget[] => {
  const targets: ChangeTarget[] = [];
  const rowCount = rowModel.getRowCount();
  for (let row = 0; row < rowCount; row += 1) {
    if (rowModel.getRemovedRow?.(row) !== undefined) {
      targets.push({ row, col: -1, kind: 'removed' });
      continue;
    }
    const data = rowModel.getRow(row);
    if (data == null || rowModel.getLabelRow?.(row) !== undefined || rowModel.getGroupRow?.(row) !== undefined) {
      continue;
    }
    const key = rowModel.getRowKey(row);
    if (source.isAddedRow(key)) {
      targets.push({ row, col: -1, kind: 'added' });
      continue;
    }
    const saved = source.getUnsavedCells(key);
    if (saved === undefined) {
      continue;
    }
    orderedColumns.forEach((column, col) => {
      if (isUnsavedCell(data, column, saved)) {
        targets.push({ row, col, kind: 'cell' });
      }
    });
  }
  return targets;
};