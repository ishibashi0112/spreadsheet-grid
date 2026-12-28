/* eslint-disable */
// @ts-nocheck 試作
import { createSelectionAggregatesRunner, resolveSyncSelectionAggregates, selectSelectionAggregatesResult } from '@ishibashi0112/spreadsheet-grid-core/internal/controllers/selectionAggregatesRunner';
import { createSelectionAggregateTargetStabilizer, resolveSelectionAggregateTarget } from '@ishibashi0112/spreadsheet-grid-core/internal/logic/selectionAggregates';
import { GridSelectionAggregates } from '../../view/GridSelectionAggregates';
import { BASIC_HOSTS, useSelectionAggregatesHost } from '../basicsHost';
const resolveTarget = ({ enabled, selection, viewRowCount, orderedColumns, extraSelections, multiRange }) => !enabled ? null : multiRange !== undefined && extraSelections?.length > 0
  ? multiRange.toRangesAggregateTarget(multiRange.splitRangesIntoBands(multiRange.toRangeRects(selection ? [...extraSelections, selection] : extraSelections, viewRowCount, orderedColumns.length)), orderedColumns)
  : resolveSelectionAggregateTarget(selection, viewRowCount, orderedColumns);
const impl = { create: () => createSelectionAggregatesRunner(), createStabilizer: () => createSelectionAggregateTargetStabilizer(), resolveTarget, resolveSync: resolveSyncSelectionAggregates, select: selectSelectionAggregatesResult };
export const selectionAggregatesLate = { ...BASIC_HOSTS.selectionAggregates, useSelectionAggregates: (a) => useSelectionAggregatesHost(a, impl), SelectionAggregates: GridSelectionAggregates };