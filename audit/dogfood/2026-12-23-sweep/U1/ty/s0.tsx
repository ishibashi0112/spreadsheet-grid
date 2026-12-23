import type * as O from 'olds'; import type * as N from 'news'
interface Row { id: number; name: string; at: Date; who: { id: number } }
export function v_SpreadsheetGrid(x: typeof N.SpreadsheetGrid): typeof O.SpreadsheetGrid { return x }
export function v_createSpreadsheetGrid(x: typeof N.createSpreadsheetGrid): typeof O.createSpreadsheetGrid { return x }
export function i_CreateSpreadsheetGridOptions(x: O.CreateSpreadsheetGridOptions): N.CreateSpreadsheetGridOptions { return x }
export function o_CreateSpreadsheetGridOptions(x: N.CreateSpreadsheetGridOptions): O.CreateSpreadsheetGridOptions { return x }
export function i_GridFeature(x: O.GridFeature<any>): N.GridFeature<any> { return x }
export function o_GridFeature(x: N.GridFeature<any>): O.GridFeature<any> { return x }
export function i_GridFeatureName(x: O.GridFeatureName): N.GridFeatureName { return x }
export function o_GridFeatureName(x: N.GridFeatureName): O.GridFeatureName { return x }
export function i_GridFeatures(x: O.GridFeatures): N.GridFeatures { return x }
export function o_GridFeatures(x: N.GridFeatures): O.GridFeatures { return x }
export function v_exportFeature(x: typeof N.exportFeature): typeof O.exportFeature { return x }
export function v_autoHeightFeature(x: typeof N.autoHeightFeature): typeof O.autoHeightFeature { return x }
export function v_rowHeightsFeature(x: typeof N.rowHeightsFeature): typeof O.rowHeightsFeature { return x }
export function v_conditionalFormatFeature(x: typeof N.conditionalFormatFeature): typeof O.conditionalFormatFeature { return x }
export function v_totalRowFeature(x: typeof N.totalRowFeature): typeof O.totalRowFeature { return x }
export function v_pinnedRowsFeature(x: typeof N.pinnedRowsFeature): typeof O.pinnedRowsFeature { return x }
export function v_columnGroupsFeature(x: typeof N.columnGroupsFeature): typeof O.columnGroupsFeature { return x }
export function v_headerFiltersFeature(x: typeof N.headerFiltersFeature): typeof O.headerFiltersFeature { return x }
export function v_selectionAggregatesFeature(x: typeof N.selectionAggregatesFeature): typeof O.selectionAggregatesFeature { return x }
export function v_scrollHintFeature(x: typeof N.scrollHintFeature): typeof O.scrollHintFeature { return x }
export function v_motionExtrasFeature(x: typeof N.motionExtrasFeature): typeof O.motionExtrasFeature { return x }
export function v_findFeature(x: typeof N.findFeature): typeof O.findFeature { return x }
export function v_findReplaceFeature(x: typeof N.findReplaceFeature): typeof O.findReplaceFeature { return x }
export function v_richCopyFeature(x: typeof N.richCopyFeature): typeof O.richCopyFeature { return x }
export function v_imeDirectInputFeature(x: typeof N.imeDirectInputFeature): typeof O.imeDirectInputFeature { return x }
export function v_selectSearchFeature(x: typeof N.selectSearchFeature): typeof O.selectSearchFeature { return x }
export function v_dateTimeEditorsFeature(x: typeof N.dateTimeEditorsFeature): typeof O.dateTimeEditorsFeature { return x }
export function v_multiSelectFeature(x: typeof N.multiSelectFeature): typeof O.multiSelectFeature { return x }
export function v_changeTrackingFeature(x: typeof N.changeTrackingFeature): typeof O.changeTrackingFeature { return x }
export function v_diffViewFeature(x: typeof N.diffViewFeature): typeof O.diffViewFeature { return x }
export function v_rangeDecorationsFeature(x: typeof N.rangeDecorationsFeature): typeof O.rangeDecorationsFeature { return x }
export function v_paginationFeature(x: typeof N.paginationFeature): typeof O.paginationFeature { return x }
export function v_cellSpanFeature(x: typeof N.cellSpanFeature): typeof O.cellSpanFeature { return x }
export function v_multiRangeSelectionFeature(x: typeof N.multiRangeSelectionFeature): typeof O.multiRangeSelectionFeature { return x }
export function v_rowEditFeature(x: typeof N.rowEditFeature): typeof O.rowEditFeature { return x }
export function v_advancedFilterFeature(x: typeof N.advancedFilterFeature): typeof O.advancedFilterFeature { return x }
export function v_printFeature(x: typeof N.printFeature): typeof O.printFeature { return x }
export function v_excelShortcutsFeature(x: typeof N.excelShortcutsFeature): typeof O.excelShortcutsFeature { return x }
export function v_newRowFeature(x: typeof N.newRowFeature): typeof O.newRowFeature { return x }
export function v_treeDataFeature(x: typeof N.treeDataFeature): typeof O.treeDataFeature { return x }
export function v_columnAutosizeFeature(x: typeof N.columnAutosizeFeature): typeof O.columnAutosizeFeature { return x }
export function v_columnReorderFeature(x: typeof N.columnReorderFeature): typeof O.columnReorderFeature { return x }
export function v_rowDragFeature(x: typeof N.rowDragFeature): typeof O.rowDragFeature { return x }
export function v_fillHandleFeature(x: typeof N.fillHandleFeature): typeof O.fillHandleFeature { return x }
export function v_contextMenuFeature(x: typeof N.contextMenuFeature): typeof O.contextMenuFeature { return x }
export function v_standardContextMenuFeature(x: typeof N.standardContextMenuFeature): typeof O.standardContextMenuFeature { return x }
export function v_cellNotesFeature(x: typeof N.cellNotesFeature): typeof O.cellNotesFeature { return x }
export function v_filteringFeature(x: typeof N.filteringFeature): typeof O.filteringFeature { return x }
export function v_columnMenuFeature(x: typeof N.columnMenuFeature): typeof O.columnMenuFeature { return x }
export function v_toolPanelFeature(x: typeof N.toolPanelFeature): typeof O.toolPanelFeature { return x }
export function v_groupingFeature(x: typeof N.groupingFeature): typeof O.groupingFeature { return x }
export function v_labelRowFeature(x: typeof N.labelRowFeature): typeof O.labelRowFeature { return x }
export function v_serverSideFeature(x: typeof N.serverSideFeature): typeof O.serverSideFeature { return x }
export function v_standardFeatures(x: typeof N.standardFeatures): typeof O.standardFeatures { return x }
export function v_numberFormatter(x: typeof N.numberFormatter): typeof O.numberFormatter { return x }
export function v_numberParser(x: typeof N.numberParser): typeof O.numberParser { return x }
export function v_restoreColumnsFromState(x: typeof N.restoreColumnsFromState): typeof O.restoreColumnsFromState { return x }
export function v_preloadGridPopups(x: typeof N.preloadGridPopups): typeof O.preloadGridPopups { return x }
export function i_SpreadsheetGridProps(x: O.SpreadsheetGridProps<Row, any>): N.SpreadsheetGridProps<Row, any> { return x }
export function o_SpreadsheetGridProps(x: N.SpreadsheetGridProps<Row, any>): O.SpreadsheetGridProps<Row, any> { return x }
export function i_GridColumn(x: O.GridColumn<Row>): N.GridColumn<Row> { return x }
export function o_GridColumn(x: N.GridColumn<Row>): O.GridColumn<Row> { return x }
export function i_GridColumnPinned(x: O.GridColumnPinned): N.GridColumnPinned { return x }
export function o_GridColumnPinned(x: N.GridColumnPinned): O.GridColumnPinned { return x }
export function i_GridColumnEditor(x: O.GridColumnEditor<Row>): N.GridColumnEditor<Row> { return x }
export function o_GridColumnEditor(x: N.GridColumnEditor<Row>): O.GridColumnEditor<Row> { return x }
export function i_EditorCommitDirection(x: O.EditorCommitDirection): N.EditorCommitDirection { return x }
export function o_EditorCommitDirection(x: N.EditorCommitDirection): O.EditorCommitDirection { return x }
export function i_EditorEnterMove(x: O.EditorEnterMove): N.EditorEnterMove { return x }
export function o_EditorEnterMove(x: N.EditorEnterMove): O.EditorEnterMove { return x }
export function i_CellEditorContext(x: O.CellEditorContext<Row>): N.CellEditorContext<Row> { return x }
export function o_CellEditorContext(x: N.CellEditorContext<Row>): O.CellEditorContext<Row> { return x }
export function i_GridSelectEditorOption(x: O.GridSelectEditorOption): N.GridSelectEditorOption { return x }
export function o_GridSelectEditorOption(x: N.GridSelectEditorOption): O.GridSelectEditorOption { return x }
export function i_GridSelectLoadOptionsParams(x: O.GridSelectLoadOptionsParams<Row>): N.GridSelectLoadOptionsParams<Row> { return x }
export function o_GridSelectLoadOptionsParams(x: N.GridSelectLoadOptionsParams<Row>): O.GridSelectLoadOptionsParams<Row> { return x }
export function i_GridSelectFillRowContext(x: O.GridSelectFillRowContext<Row>): N.GridSelectFillRowContext<Row> { return x }
export function o_GridSelectFillRowContext(x: N.GridSelectFillRowContext<Row>): O.GridSelectFillRowContext<Row> { return x }
export function i_GridSpanRowsParams(x: O.GridSpanRowsParams<Row>): N.GridSpanRowsParams<Row> { return x }
export function o_GridSpanRowsParams(x: N.GridSpanRowsParams<Row>): O.GridSpanRowsParams<Row> { return x }
export function i_GridColSpanContext(x: O.GridColSpanContext<Row>): N.GridColSpanContext<Row> { return x }
export function o_GridColSpanContext(x: N.GridColSpanContext<Row>): O.GridColSpanContext<Row> { return x }
export function i_GridValidationMode(x: O.GridValidationMode): N.GridValidationMode { return x }
export function o_GridValidationMode(x: N.GridValidationMode): O.GridValidationMode { return x }
export function i_CellValidationContext(x: O.CellValidationContext<Row>): N.CellValidationContext<Row> { return x }
export function o_CellValidationContext(x: N.CellValidationContext<Row>): O.CellValidationContext<Row> { return x }
export function i_CellValidationResult(x: O.CellValidationResult): N.CellValidationResult { return x }
export function o_CellValidationResult(x: N.CellValidationResult): O.CellValidationResult { return x }
export function i_GridInvalidCell(x: O.GridInvalidCell): N.GridInvalidCell { return x }
export function o_GridInvalidCell(x: N.GridInvalidCell): O.GridInvalidCell { return x }
export function i_EditorCommitResult(x: O.EditorCommitResult): N.EditorCommitResult { return x }
export function o_EditorCommitResult(x: N.EditorCommitResult): O.EditorCommitResult { return x }
export function i_GridChanges(x: O.GridChanges<Row>): N.GridChanges<Row> { return x }
export function o_GridChanges(x: N.GridChanges<Row>): O.GridChanges<Row> { return x }
export function i_GridChangedRow(x: O.GridChangedRow<Row>): N.GridChangedRow<Row> { return x }
export function o_GridChangedRow(x: N.GridChangedRow<Row>): O.GridChangedRow<Row> { return x }
export function i_GridChangesSummary(x: O.GridChangesSummary): N.GridChangesSummary { return x }
export function o_GridChangesSummary(x: N.GridChangesSummary): O.GridChangesSummary { return x }
export function i_GridChangesSavedTarget(x: O.GridChangesSavedTarget<Row>): N.GridChangesSavedTarget<Row> { return x }
export function o_GridChangesSavedTarget(x: N.GridChangesSavedTarget<Row>): O.GridChangesSavedTarget<Row> { return x }
export function i_GridAddedRow(x: O.GridAddedRow<Row>): N.GridAddedRow<Row> { return x }
export function o_GridAddedRow(x: N.GridAddedRow<Row>): O.GridAddedRow<Row> { return x }
export function i_GridRemovedRow(x: O.GridRemovedRow<Row>): N.GridRemovedRow<Row> { return x }
export function o_GridRemovedRow(x: N.GridRemovedRow<Row>): O.GridRemovedRow<Row> { return x }
export function i_GridTrackChangesOptions(x: O.GridTrackChangesOptions<Row>): N.GridTrackChangesOptions<Row> { return x }
export function o_GridTrackChangesOptions(x: N.GridTrackChangesOptions<Row>): O.GridTrackChangesOptions<Row> { return x }
export function i_GridRangeDecoration(x: O.GridRangeDecoration): N.GridRangeDecoration { return x }
export function o_GridRangeDecoration(x: N.GridRangeDecoration): O.GridRangeDecoration { return x }
export function i_GridTreeDataOptions(x: O.GridTreeDataOptions<Row>): N.GridTreeDataOptions<Row> { return x }
export function o_GridTreeDataOptions(x: N.GridTreeDataOptions<Row>): O.GridTreeDataOptions<Row> { return x }
export function i_GridTreeRow(x: O.GridTreeRow): N.GridTreeRow { return x }
export function o_GridTreeRow(x: N.GridTreeRow): O.GridTreeRow { return x }
export function i_CellTreeContext(x: O.CellTreeContext): N.CellTreeContext { return x }
export function o_CellTreeContext(x: N.CellTreeContext): O.CellTreeContext { return x }
export function i_CellTreeState(x: O.CellTreeState): N.CellTreeState { return x }
export function o_CellTreeState(x: N.CellTreeState): O.CellTreeState { return x }
export function i_TreeRowOpenChangeParams(x: O.TreeRowOpenChangeParams): N.TreeRowOpenChangeParams { return x }
export function o_TreeRowOpenChangeParams(x: N.TreeRowOpenChangeParams): O.TreeRowOpenChangeParams { return x }
export function i_GridRevealRowOptions(x: O.GridRevealRowOptions): N.GridRevealRowOptions { return x }
export function o_GridRevealRowOptions(x: N.GridRevealRowOptions): O.GridRevealRowOptions { return x }
export function i_GridRowKey(x: O.GridRowKey): N.GridRowKey { return x }
export function o_GridRowKey(x: N.GridRowKey): O.GridRowKey { return x }
export function i_GridAggFuncName(x: O.GridAggFuncName): N.GridAggFuncName { return x }
export function o_GridAggFuncName(x: N.GridAggFuncName): O.GridAggFuncName { return x }
export function i_GridAggFuncParams(x: O.GridAggFuncParams<Row>): N.GridAggFuncParams<Row> { return x }
export function o_GridAggFuncParams(x: N.GridAggFuncParams<Row>): O.GridAggFuncParams<Row> { return x }
export function i_GridAggFunc(x: O.GridAggFunc<Row>): N.GridAggFunc<Row> { return x }
export function o_GridAggFunc(x: N.GridAggFunc<Row>): O.GridAggFunc<Row> { return x }
export function i_GridGroupRow(x: O.GridGroupRow): N.GridGroupRow { return x }
export function o_GridGroupRow(x: N.GridGroupRow): O.GridGroupRow { return x }
export function i_GridSelectFilterOption(x: O.GridSelectFilterOption): N.GridSelectFilterOption { return x }
export function o_GridSelectFilterOption(x: N.GridSelectFilterOption): O.GridSelectFilterOption { return x }
export function i_GetFilterOptionsParams(x: O.GetFilterOptionsParams<Row>): N.GetFilterOptionsParams<Row> { return x }
export function o_GetFilterOptionsParams(x: N.GetFilterOptionsParams<Row>): O.GetFilterOptionsParams<Row> { return x }
export function i_GetFilterOptionsResult(x: O.GetFilterOptionsResult): N.GetFilterOptionsResult { return x }
export function o_GetFilterOptionsResult(x: N.GetFilterOptionsResult): O.GetFilterOptionsResult { return x }
export function i_ColumnFilterTypeOption(x: O.ColumnFilterTypeOption): N.ColumnFilterTypeOption { return x }
export function o_ColumnFilterTypeOption(x: N.ColumnFilterTypeOption): O.ColumnFilterTypeOption { return x }
export function i_ColumnFilterUiType(x: O.ColumnFilterUiType): N.ColumnFilterUiType { return x }
export function o_ColumnFilterUiType(x: N.ColumnFilterUiType): O.ColumnFilterUiType { return x }
export function i_CellRenderContext(x: O.CellRenderContext<Row>): N.CellRenderContext<Row> { return x }
export function o_CellRenderContext(x: N.CellRenderContext<Row>): O.CellRenderContext<Row> { return x }
export function i_HeaderRenderContext(x: O.HeaderRenderContext<Row>): N.HeaderRenderContext<Row> { return x }
export function o_HeaderRenderContext(x: N.HeaderRenderContext<Row>): O.HeaderRenderContext<Row> { return x }
export function i_GridColumnGroup(x: O.GridColumnGroup): N.GridColumnGroup { return x }
export function o_GridColumnGroup(x: N.GridColumnGroup): O.GridColumnGroup { return x }
export function i_GridColumnGroupCollapsible(x: O.GridColumnGroupCollapsible): N.GridColumnGroupCollapsible { return x }
export function o_GridColumnGroupCollapsible(x: N.GridColumnGroupCollapsible): O.GridColumnGroupCollapsible { return x }
export function i_ColumnGroupHeaderRenderContext(x: O.ColumnGroupHeaderRenderContext): N.ColumnGroupHeaderRenderContext { return x }
export function o_ColumnGroupHeaderRenderContext(x: N.ColumnGroupHeaderRenderContext): O.ColumnGroupHeaderRenderContext { return x }
export function i_ColumnGroupOpenChangeParams(x: O.ColumnGroupOpenChangeParams): N.ColumnGroupOpenChangeParams { return x }
export function o_ColumnGroupOpenChangeParams(x: N.ColumnGroupOpenChangeParams): O.ColumnGroupOpenChangeParams { return x }
export function i_GridExportColumnGroup(x: O.GridExportColumnGroup): N.GridExportColumnGroup { return x }
export function o_GridExportColumnGroup(x: N.GridExportColumnGroup): O.GridExportColumnGroup { return x }
export function i_GridExportCellSpan(x: O.GridExportCellSpan): N.GridExportCellSpan { return x }
export function o_GridExportCellSpan(x: N.GridExportCellSpan): O.GridExportCellSpan { return x }
export function i_CellStyleContext(x: O.CellStyleContext<Row>): N.CellStyleContext<Row> { return x }
export function o_CellStyleContext(x: N.CellStyleContext<Row>): O.CellStyleContext<Row> { return x }
export function i_CanEditCellContext(x: O.CanEditCellContext): N.CanEditCellContext { return x }
export function o_CanEditCellContext(x: N.CanEditCellContext): O.CanEditCellContext { return x }
export function i_GridConditionalFormat(x: O.GridConditionalFormat<Row>): N.GridConditionalFormat<Row> { return x }
export function o_GridConditionalFormat(x: N.GridConditionalFormat<Row>): O.GridConditionalFormat<Row> { return x }
export function i_RowStyleContext(x: O.RowStyleContext<Row>): N.RowStyleContext<Row> { return x }
export function o_RowStyleContext(x: N.RowStyleContext<Row>): O.RowStyleContext<Row> { return x }
export function i_DetailRowOptions(x: O.DetailRowOptions<Row>): N.DetailRowOptions<Row> { return x }
export function o_DetailRowOptions(x: N.DetailRowOptions<Row>): O.DetailRowOptions<Row> { return x }
export function i_GridClassNames(x: O.GridClassNames): N.GridClassNames { return x }
export function o_GridClassNames(x: N.GridClassNames): O.GridClassNames { return x }
export function i_GridSlotProps(x: O.GridSlotProps): N.GridSlotProps { return x }
export function o_GridSlotProps(x: N.GridSlotProps): O.GridSlotProps { return x }
export function i_GridFrameworkTypes(x: O.GridFrameworkTypes): N.GridFrameworkTypes { return x }
export function o_GridFrameworkTypes(x: N.GridFrameworkTypes): O.GridFrameworkTypes { return x }
export function i_SolidGridTypes(x: O.SolidGridTypes): N.SolidGridTypes { return x }
export function o_SolidGridTypes(x: N.SolidGridTypes): O.SolidGridTypes { return x }
export function i_DetailRowRenderContext(x: O.DetailRowRenderContext<Row>): N.DetailRowRenderContext<Row> { return x }
export function o_DetailRowRenderContext(x: N.DetailRowRenderContext<Row>): O.DetailRowRenderContext<Row> { return x }
export function i_CellDetailContext(x: O.CellDetailContext): N.CellDetailContext { return x }
export function o_CellDetailContext(x: N.CellDetailContext): O.CellDetailContext { return x }
export function i_LabelRowOptions(x: O.LabelRowOptions<Row, any>): N.LabelRowOptions<Row, any> { return x }
export function o_LabelRowOptions(x: N.LabelRowOptions<Row, any>): O.LabelRowOptions<Row, any> { return x }
export function i_LabelRowRenderContext(x: O.LabelRowRenderContext<Row>): N.LabelRowRenderContext<Row> { return x }
export function o_LabelRowRenderContext(x: N.LabelRowRenderContext<Row>): O.LabelRowRenderContext<Row> { return x }
export function i_GridLabelRow(x: O.GridLabelRow<Row>): N.GridLabelRow<Row> { return x }
export function o_GridLabelRow(x: N.GridLabelRow<Row>): O.GridLabelRow<Row> { return x }
export function i_LabelRowSortMode(x: O.LabelRowSortMode): N.LabelRowSortMode { return x }
export function o_LabelRowSortMode(x: N.LabelRowSortMode): O.LabelRowSortMode { return x }
export function i_TotalRowOptions(x: O.TotalRowOptions<Row>): N.TotalRowOptions<Row> { return x }
export function o_TotalRowOptions(x: N.TotalRowOptions<Row>): O.TotalRowOptions<Row> { return x }
export function i_TotalRowCellContext(x: O.TotalRowCellContext<Row>): N.TotalRowCellContext<Row> { return x }
export function o_TotalRowCellContext(x: N.TotalRowCellContext<Row>): O.TotalRowCellContext<Row> { return x }
export function i_TotalRowCellKind(x: O.TotalRowCellKind): N.TotalRowCellKind { return x }
export function o_TotalRowCellKind(x: N.TotalRowCellKind): O.TotalRowCellKind { return x }
export function i_FillHandleOptions(x: O.FillHandleOptions<Row>): N.FillHandleOptions<Row> { return x }
export function o_FillHandleOptions(x: N.FillHandleOptions<Row>): O.FillHandleOptions<Row> { return x }
export function i_GridFillValueParams(x: O.GridFillValueParams<Row>): N.GridFillValueParams<Row> { return x }
export function o_GridFillValueParams(x: N.GridFillValueParams<Row>): O.GridFillValueParams<Row> { return x }
export function i_GridFillDirection(x: O.GridFillDirection): N.GridFillDirection { return x }
export function o_GridFillDirection(x: N.GridFillDirection): O.GridFillDirection { return x }
export function i_GridFillKind(x: O.GridFillKind): N.GridFillKind { return x }
export function o_GridFillKind(x: N.GridFillKind): O.GridFillKind { return x }
export function i_RowDragContext(x: O.RowDragContext): N.RowDragContext { return x }
export function o_RowDragContext(x: N.RowDragContext): O.RowDragContext { return x }
export function i_RowMoveParams(x: O.RowMoveParams<Row>): N.RowMoveParams<Row> { return x }
export function o_RowMoveParams(x: N.RowMoveParams<Row>): O.RowMoveParams<Row> { return x }
export function i_RowDropParams(x: O.RowDropParams<Row>): N.RowDropParams<Row> { return x }
export function o_RowDropParams(x: N.RowDropParams<Row>): O.RowDropParams<Row> { return x }
export function i_GridCellRef(x: O.GridCellRef<Row>): N.GridCellRef<Row> { return x }
export function o_GridCellRef(x: N.GridCellRef<Row>): O.GridCellRef<Row> { return x }
export function i_GridCellEventParams(x: O.GridCellEventParams<Row>): N.GridCellEventParams<Row> { return x }
export function o_GridCellEventParams(x: N.GridCellEventParams<Row>): O.GridCellEventParams<Row> { return x }
export function i_GridCellDoubleClickParams(x: O.GridCellDoubleClickParams<Row>): N.GridCellDoubleClickParams<Row> { return x }
export function o_GridCellDoubleClickParams(x: N.GridCellDoubleClickParams<Row>): O.GridCellDoubleClickParams<Row> { return x }
export function i_CellValueFormatter(x: O.CellValueFormatter<Row>): N.CellValueFormatter<Row> { return x }
export function o_CellValueFormatter(x: N.CellValueFormatter<Row>): O.CellValueFormatter<Row> { return x }
export function i_CellValueFormatterParams(x: O.CellValueFormatterParams<Row>): N.CellValueFormatterParams<Row> { return x }
export function o_CellValueFormatterParams(x: N.CellValueFormatterParams<Row>): O.CellValueFormatterParams<Row> { return x }
export function i_SpreadsheetGridSlotContext(x: O.SpreadsheetGridSlotContext<Row>): N.SpreadsheetGridSlotContext<Row> { return x }
export function o_SpreadsheetGridSlotContext(x: N.SpreadsheetGridSlotContext<Row>): O.SpreadsheetGridSlotContext<Row> { return x }
export function i_SpreadsheetGridDerivedSummary(x: O.SpreadsheetGridDerivedSummary): N.SpreadsheetGridDerivedSummary { return x }
export function o_SpreadsheetGridDerivedSummary(x: N.SpreadsheetGridDerivedSummary): O.SpreadsheetGridDerivedSummary { return x }
export function i_SpreadsheetGridSelectionStats(x: O.SpreadsheetGridSelectionStats): N.SpreadsheetGridSelectionStats { return x }
export function o_SpreadsheetGridSelectionStats(x: N.SpreadsheetGridSelectionStats): O.SpreadsheetGridSelectionStats { return x }
export function i_GridLocaleText(x: O.GridLocaleText): N.GridLocaleText { return x }
export function o_GridLocaleText(x: N.GridLocaleText): O.GridLocaleText { return x }
export function i_GridLocaleTextTemplate(x: O.GridLocaleTextTemplate<unknown>): N.GridLocaleTextTemplate<unknown> { return x }
export function o_GridLocaleTextTemplate(x: N.GridLocaleTextTemplate<unknown>): O.GridLocaleTextTemplate<unknown> { return x }
export function i_GridVerticalAlign(x: O.GridVerticalAlign): N.GridVerticalAlign { return x }
export function o_GridVerticalAlign(x: N.GridVerticalAlign): O.GridVerticalAlign { return x }
export function i_GridTextEditorEnterKey(x: O.GridTextEditorEnterKey): N.GridTextEditorEnterKey { return x }
export function o_GridTextEditorEnterKey(x: N.GridTextEditorEnterKey): O.GridTextEditorEnterKey { return x }
export function i_GlobalFilterStatus(x: O.GlobalFilterStatus): N.GlobalFilterStatus { return x }
export function o_GlobalFilterStatus(x: N.GlobalFilterStatus): O.GlobalFilterStatus { return x }
export function i_GridSelectionAggregates(x: O.GridSelectionAggregates): N.GridSelectionAggregates { return x }
export function o_GridSelectionAggregates(x: N.GridSelectionAggregates): O.GridSelectionAggregates { return x }
export function i_CellCoord(x: O.CellCoord): N.CellCoord { return x }
export function o_CellCoord(x: N.CellCoord): O.CellCoord { return x }
export function i_CellRange(x: O.CellRange): N.CellRange { return x }
export function o_CellRange(x: N.CellRange): O.CellRange { return x }
export function i_GridSelection(x: O.GridSelection): N.GridSelection { return x }
export function o_GridSelection(x: N.GridSelection): O.GridSelection { return x }
export function i_GridSortState(x: O.GridSortState): N.GridSortState { return x }
export function o_GridSortState(x: N.GridSortState): O.GridSortState { return x }
export function i_GridSortEntry(x: O.GridSortEntry): N.GridSortEntry { return x }
export function o_GridSortEntry(x: N.GridSortEntry): O.GridSortEntry { return x }
export function i_GridSortDirection(x: O.GridSortDirection): N.GridSortDirection { return x }
export function o_GridSortDirection(x: N.GridSortDirection): O.GridSortDirection { return x }
export function i_ColumnFilterValue(x: O.ColumnFilterValue): N.ColumnFilterValue { return x }
export function o_ColumnFilterValue(x: N.ColumnFilterValue): O.ColumnFilterValue { return x }
export function i_GridFilterState(x: O.GridFilterState): N.GridFilterState { return x }
export function o_GridFilterState(x: N.GridFilterState): O.GridFilterState { return x }
export function i_SetColumnFilterValue(x: O.SetColumnFilterValue): N.SetColumnFilterValue { return x }
export function o_SetColumnFilterValue(x: N.SetColumnFilterValue): O.SetColumnFilterValue { return x }
export function i_NumberColumnFilterValue(x: O.NumberColumnFilterValue): N.NumberColumnFilterValue { return x }
export function o_NumberColumnFilterValue(x: N.NumberColumnFilterValue): O.NumberColumnFilterValue { return x }
export function i_NumberSetColumnFilterValue(x: O.NumberSetColumnFilterValue): N.NumberSetColumnFilterValue { return x }
export function o_NumberSetColumnFilterValue(x: N.NumberSetColumnFilterValue): O.NumberSetColumnFilterValue { return x }
export function i_ParsedNumberFilter(x: O.ParsedNumberFilter): N.ParsedNumberFilter { return x }
export function o_ParsedNumberFilter(x: N.ParsedNumberFilter): O.ParsedNumberFilter { return x }
export function i_TextSetColumnFilterValue(x: O.TextSetColumnFilterValue): N.TextSetColumnFilterValue { return x }
export function o_TextSetColumnFilterValue(x: N.TextSetColumnFilterValue): O.TextSetColumnFilterValue { return x }
export function i_ParsedTextFilter(x: O.ParsedTextFilter): N.ParsedTextFilter { return x }
export function o_ParsedTextFilter(x: N.ParsedTextFilter): O.ParsedTextFilter { return x }
export function i_DateSetColumnFilterValue(x: O.DateSetColumnFilterValue): N.DateSetColumnFilterValue { return x }
export function o_DateSetColumnFilterValue(x: N.DateSetColumnFilterValue): O.DateSetColumnFilterValue { return x }
export function i_ParsedDateFilter(x: O.ParsedDateFilter): N.ParsedDateFilter { return x }
export function o_ParsedDateFilter(x: N.ParsedDateFilter): O.ParsedDateFilter { return x }
export function i_ColumnFilterJoin(x: O.ColumnFilterJoin): N.ColumnFilterJoin { return x }
export function o_ColumnFilterJoin(x: N.ColumnFilterJoin): O.ColumnFilterJoin { return x }
export function i_ColumnFilterSecond(x: O.ColumnFilterSecond<unknown>): N.ColumnFilterSecond<unknown> { return x }
export function o_ColumnFilterSecond(x: N.ColumnFilterSecond<unknown>): O.ColumnFilterSecond<unknown> { return x }
export function i_GridHeaderFiltersOptions(x: O.GridHeaderFiltersOptions): N.GridHeaderFiltersOptions { return x }
export function o_GridHeaderFiltersOptions(x: N.GridHeaderFiltersOptions): O.GridHeaderFiltersOptions { return x }
export function i_DateFilterPreset(x: O.DateFilterPreset): N.DateFilterPreset { return x }
export function o_DateFilterPreset(x: N.DateFilterPreset): O.DateFilterPreset { return x }
export function i_DateFilterPresetOption(x: O.DateFilterPresetOption): N.DateFilterPresetOption { return x }
export function o_DateFilterPresetOption(x: N.DateFilterPresetOption): O.DateFilterPresetOption { return x }
export function i_CustomDateFilterPreset(x: O.CustomDateFilterPreset): N.CustomDateFilterPreset { return x }
export function o_CustomDateFilterPreset(x: N.CustomDateFilterPreset): O.CustomDateFilterPreset { return x }
export function i_DateFilterPresetRange(x: O.DateFilterPresetRange): N.DateFilterPresetRange { return x }
export function o_DateFilterPresetRange(x: N.DateFilterPresetRange): O.DateFilterPresetRange { return x }
export function i_FilterDateInputContext(x: O.FilterDateInputContext): N.FilterDateInputContext { return x }
export function o_FilterDateInputContext(x: N.FilterDateInputContext): O.FilterDateInputContext { return x }
export function i_TextColumnFilterValue(x: O.TextColumnFilterValue): N.TextColumnFilterValue { return x }
export function o_TextColumnFilterValue(x: N.TextColumnFilterValue): O.TextColumnFilterValue { return x }
export function i_DateColumnFilterValue(x: O.DateColumnFilterValue): N.DateColumnFilterValue { return x }
export function o_DateColumnFilterValue(x: N.DateColumnFilterValue): O.DateColumnFilterValue { return x }
export function i_SelectColumnFilterValue(x: O.SelectColumnFilterValue): N.SelectColumnFilterValue { return x }
export function o_SelectColumnFilterValue(x: N.SelectColumnFilterValue): O.SelectColumnFilterValue { return x }
export function i_CustomColumnFilterValue(x: O.CustomColumnFilterValue): N.CustomColumnFilterValue { return x }
export function o_CustomColumnFilterValue(x: N.CustomColumnFilterValue): O.CustomColumnFilterValue { return x }
export function i_ServerSideDataSource(x: O.ServerSideDataSource<Row>): N.ServerSideDataSource<Row> { return x }
export function o_ServerSideDataSource(x: N.ServerSideDataSource<Row>): O.ServerSideDataSource<Row> { return x }
export function i_ServerSideQuery(x: O.ServerSideQuery): N.ServerSideQuery { return x }
export function o_ServerSideQuery(x: N.ServerSideQuery): O.ServerSideQuery { return x }
export function i_ServerSideGetRowsParams(x: O.ServerSideGetRowsParams): N.ServerSideGetRowsParams { return x }
export function o_ServerSideGetRowsParams(x: N.ServerSideGetRowsParams): O.ServerSideGetRowsParams { return x }
export function i_ServerSideGetRowsResult(x: O.ServerSideGetRowsResult<Row>): N.ServerSideGetRowsResult<Row> { return x }
export function o_ServerSideGetRowsResult(x: N.ServerSideGetRowsResult<Row>): O.ServerSideGetRowsResult<Row> { return x }
export function i_ServerSideLoadErrorParams(x: O.ServerSideLoadErrorParams): N.ServerSideLoadErrorParams { return x }
export function o_ServerSideLoadErrorParams(x: N.ServerSideLoadErrorParams): O.ServerSideLoadErrorParams { return x }
export function i_ServerSideCellChange(x: O.ServerSideCellChange): N.ServerSideCellChange { return x }
export function o_ServerSideCellChange(x: N.ServerSideCellChange): O.ServerSideCellChange { return x }
export function i_ServerSideRowUpdate(x: O.ServerSideRowUpdate<Row>): N.ServerSideRowUpdate<Row> { return x }
export function o_ServerSideRowUpdate(x: N.ServerSideRowUpdate<Row>): O.ServerSideRowUpdate<Row> { return x }
export function i_ServerSideUpdateRowsParams(x: O.ServerSideUpdateRowsParams<Row>): N.ServerSideUpdateRowsParams<Row> { return x }
export function o_ServerSideUpdateRowsParams(x: N.ServerSideUpdateRowsParams<Row>): O.ServerSideUpdateRowsParams<Row> { return x }
export function i_ServerSideUpdateRowsResult(x: O.ServerSideUpdateRowsResult<Row>): N.ServerSideUpdateRowsResult<Row> { return x }
export function o_ServerSideUpdateRowsResult(x: N.ServerSideUpdateRowsResult<Row>): O.ServerSideUpdateRowsResult<Row> { return x }
export function i_ServerSideWriteErrorParams(x: O.ServerSideWriteErrorParams<Row>): N.ServerSideWriteErrorParams<Row> { return x }
export function o_ServerSideWriteErrorParams(x: N.ServerSideWriteErrorParams<Row>): O.ServerSideWriteErrorParams<Row> { return x }
export function i_RowModel(x: O.RowModel<Row>): N.RowModel<Row> { return x }
export function o_RowModel(x: N.RowModel<Row>): O.RowModel<Row> { return x }
export function i_SpreadsheetGridHandle(x: O.SpreadsheetGridHandle<Row>): N.SpreadsheetGridHandle<Row> { return x }
export function o_SpreadsheetGridHandle(x: N.SpreadsheetGridHandle<Row>): O.SpreadsheetGridHandle<Row> { return x }
export function i_RowSelectionModel(x: O.RowSelectionModel): N.RowSelectionModel { return x }
export function o_RowSelectionModel(x: N.RowSelectionModel): O.RowSelectionModel { return x }
export function i_RowSelectionMode(x: O.RowSelectionMode): N.RowSelectionMode { return x }
export function o_RowSelectionMode(x: N.RowSelectionMode): O.RowSelectionMode { return x }
export function i_ScrollAlign(x: O.ScrollAlign): N.ScrollAlign { return x }
export function o_ScrollAlign(x: N.ScrollAlign): O.ScrollAlign { return x }
export function i_GridScrollPosition(x: O.GridScrollPosition): N.GridScrollPosition { return x }
export function o_GridScrollPosition(x: N.GridScrollPosition): O.GridScrollPosition { return x }
export function i_GridScrollEventParams(x: O.GridScrollEventParams): N.GridScrollEventParams { return x }
export function o_GridScrollEventParams(x: N.GridScrollEventParams): O.GridScrollEventParams { return x }
export function i_CsvExportScope(x: O.CsvExportScope): N.CsvExportScope { return x }
export function o_CsvExportScope(x: N.CsvExportScope): O.CsvExportScope { return x }
export function i_CsvExportOptions(x: O.CsvExportOptions): N.CsvExportOptions { return x }
export function o_CsvExportOptions(x: N.CsvExportOptions): O.CsvExportOptions { return x }
export function i_GridExportOptions(x: O.GridExportOptions): N.GridExportOptions { return x }
export function o_GridExportOptions(x: N.GridExportOptions): O.GridExportOptions { return x }
export function i_GridExportCell(x: O.GridExportCell): N.GridExportCell { return x }
export function o_GridExportCell(x: N.GridExportCell): O.GridExportCell { return x }
export function i_GridExportData(x: O.GridExportData): N.GridExportData { return x }
export function o_GridExportData(x: N.GridExportData): O.GridExportData { return x }
export function i_GridState(x: O.GridState): N.GridState { return x }
export function o_GridState(x: N.GridState): O.GridState { return x }
export function i_GridStatePatch(x: O.GridStatePatch): N.GridStatePatch { return x }
export function o_GridStatePatch(x: N.GridStatePatch): O.GridStatePatch { return x }
export function i_GridColumnState(x: O.GridColumnState): N.GridColumnState { return x }
export function o_GridColumnState(x: N.GridColumnState): O.GridColumnState { return x }
export function i_GridDensity(x: O.GridDensity): N.GridDensity { return x }
export function o_GridDensity(x: N.GridDensity): O.GridDensity { return x }
export function i_GridTheme(x: O.GridTheme): N.GridTheme { return x }
export function o_GridTheme(x: N.GridTheme): O.GridTheme { return x }
export function i_UndoRedoState(x: O.UndoRedoState): N.UndoRedoState { return x }
export function o_UndoRedoState(x: N.UndoRedoState): O.UndoRedoState { return x }
export function i_GridMotion(x: O.GridMotion): N.GridMotion { return x }
export function o_GridMotion(x: N.GridMotion): O.GridMotion { return x }
export function i_GridPopupContainer(x: O.GridPopupContainer): N.GridPopupContainer { return x }
export function o_GridPopupContainer(x: N.GridPopupContainer): O.GridPopupContainer { return x }
export function i_GridGlobalFilterMatch(x: O.GridGlobalFilterMatch): N.GridGlobalFilterMatch { return x }
export function o_GridGlobalFilterMatch(x: N.GridGlobalFilterMatch): O.GridGlobalFilterMatch { return x }
export function i_GridPasteSkippedCell(x: O.GridPasteSkippedCell<Row>): N.GridPasteSkippedCell<Row> { return x }
export function o_GridPasteSkippedCell(x: N.GridPasteSkippedCell<Row>): O.GridPasteSkippedCell<Row> { return x }
export function i_GridPasteSkippedParams(x: O.GridPasteSkippedParams<Row>): N.GridPasteSkippedParams<Row> { return x }
export function o_GridPasteSkippedParams(x: N.GridPasteSkippedParams<Row>): O.GridPasteSkippedParams<Row> { return x }
export function i_GridExcelShortcutsOptions(x: O.GridExcelShortcutsOptions): N.GridExcelShortcutsOptions { return x }
export function o_GridExcelShortcutsOptions(x: N.GridExcelShortcutsOptions): O.GridExcelShortcutsOptions { return x }
export function i_GridNewRowOptions(x: O.GridNewRowOptions<Row>): N.GridNewRowOptions<Row> { return x }
export function o_GridNewRowOptions(x: N.GridNewRowOptions<Row>): O.GridNewRowOptions<Row> { return x }
export function i_GridApplyRowsOptions(x: O.GridApplyRowsOptions): N.GridApplyRowsOptions { return x }
export function o_GridApplyRowsOptions(x: N.GridApplyRowsOptions): O.GridApplyRowsOptions { return x }
export function i_GridCellValueEdit(x: O.GridCellValueEdit): N.GridCellValueEdit { return x }
export function o_GridCellValueEdit(x: N.GridCellValueEdit): O.GridCellValueEdit { return x }
export function i_GridCellValueSkip(x: O.GridCellValueSkip): N.GridCellValueSkip { return x }
export function o_GridCellValueSkip(x: N.GridCellValueSkip): O.GridCellValueSkip { return x }
export function i_GridCellValueSkipReason(x: O.GridCellValueSkipReason): N.GridCellValueSkipReason { return x }
export function o_GridCellValueSkipReason(x: N.GridCellValueSkipReason): O.GridCellValueSkipReason { return x }
export function i_GridCellValueMarked(x: O.GridCellValueMarked): N.GridCellValueMarked { return x }
export function o_GridCellValueMarked(x: N.GridCellValueMarked): O.GridCellValueMarked { return x }
export function i_GridSetCellValuesOptions(x: O.GridSetCellValuesOptions): N.GridSetCellValuesOptions { return x }
export function o_GridSetCellValuesOptions(x: N.GridSetCellValuesOptions): O.GridSetCellValuesOptions { return x }
export function i_GridSetCellValuesResult(x: O.GridSetCellValuesResult): N.GridSetCellValuesResult { return x }
export function o_GridSetCellValuesResult(x: N.GridSetCellValuesResult): O.GridSetCellValuesResult { return x }
export function i_GridRowCounts(x: O.GridRowCounts): N.GridRowCounts { return x }
export function o_GridRowCounts(x: N.GridRowCounts): O.GridRowCounts { return x }
export function i_GridPaginationOptions(x: O.GridPaginationOptions): N.GridPaginationOptions { return x }
export function o_GridPaginationOptions(x: N.GridPaginationOptions): O.GridPaginationOptions { return x }
export function i_GridPageInfo(x: O.GridPageInfo): N.GridPageInfo { return x }
export function o_GridPageInfo(x: N.GridPageInfo): O.GridPageInfo { return x }
export function i_GridPaginationContext(x: O.GridPaginationContext): N.GridPaginationContext { return x }
export function o_GridPaginationContext(x: N.GridPaginationContext): O.GridPaginationContext { return x }
export function i_GridPinnedRowPosition(x: O.GridPinnedRowPosition): N.GridPinnedRowPosition { return x }
export function o_GridPinnedRowPosition(x: N.GridPinnedRowPosition): O.GridPinnedRowPosition { return x }
export function i_FindOptions(x: O.FindOptions): N.FindOptions { return x }
export function o_FindOptions(x: N.FindOptions): O.FindOptions { return x }
export function i_FindChangeParams(x: O.FindChangeParams): N.FindChangeParams { return x }
export function o_FindChangeParams(x: N.FindChangeParams): O.FindChangeParams { return x }
export function i_GridFindOpenOptions(x: O.GridFindOpenOptions): N.GridFindOpenOptions { return x }
export function o_GridFindOpenOptions(x: N.GridFindOpenOptions): O.GridFindOpenOptions { return x }
export function i_GridFindReplaceResult(x: O.GridFindReplaceResult): N.GridFindReplaceResult { return x }
export function o_GridFindReplaceResult(x: N.GridFindReplaceResult): O.GridFindReplaceResult { return x }
export function i_GridDataBarFormat(x: O.GridDataBarFormat): N.GridDataBarFormat { return x }
export function o_GridDataBarFormat(x: N.GridDataBarFormat): O.GridDataBarFormat { return x }
export function i_GridColorScaleFormat(x: O.GridColorScaleFormat): N.GridColorScaleFormat { return x }
export function o_GridColorScaleFormat(x: N.GridColorScaleFormat): O.GridColorScaleFormat { return x }
export function i_GridChipTone(x: O.GridChipTone): N.GridChipTone { return x }
export function o_GridChipTone(x: N.GridChipTone): O.GridChipTone { return x }
export function i_GridChipSpec(x: O.GridChipSpec): N.GridChipSpec { return x }
export function o_GridChipSpec(x: N.GridChipSpec): O.GridChipSpec { return x }
export function i_GridChipMap(x: O.GridChipMap): N.GridChipMap { return x }
export function o_GridChipMap(x: N.GridChipMap): O.GridChipMap { return x }
export function i_AutoSizeColumnsMode(x: O.AutoSizeColumnsMode): N.AutoSizeColumnsMode { return x }
export function o_AutoSizeColumnsMode(x: N.AutoSizeColumnsMode): O.AutoSizeColumnsMode { return x }
export function i_GridContextMenuTarget(x: O.GridContextMenuTarget<Row>): N.GridContextMenuTarget<Row> { return x }
export function o_GridContextMenuTarget(x: N.GridContextMenuTarget<Row>): O.GridContextMenuTarget<Row> { return x }
export function i_GridContextMenuParams(x: O.GridContextMenuParams<Row>): N.GridContextMenuParams<Row> { return x }
export function o_GridContextMenuParams(x: N.GridContextMenuParams<Row>): O.GridContextMenuParams<Row> { return x }
export function i_GridContextMenuItem(x: O.GridContextMenuItem): N.GridContextMenuItem { return x }
export function o_GridContextMenuItem(x: N.GridContextMenuItem): O.GridContextMenuItem { return x }
export function i_GridContextMenuActionItem(x: O.GridContextMenuActionItem): N.GridContextMenuActionItem { return x }
export function o_GridContextMenuActionItem(x: N.GridContextMenuActionItem): O.GridContextMenuActionItem { return x }
export function i_GridContextMenuLabelItem(x: O.GridContextMenuLabelItem): N.GridContextMenuLabelItem { return x }
export function o_GridContextMenuLabelItem(x: N.GridContextMenuLabelItem): O.GridContextMenuLabelItem { return x }
export function i_GridContextMenuSeparatorItem(x: O.GridContextMenuSeparatorItem): N.GridContextMenuSeparatorItem { return x }
export function o_GridContextMenuSeparatorItem(x: N.GridContextMenuSeparatorItem): O.GridContextMenuSeparatorItem { return x }
export function i_GridContextMenuCustomItem(x: O.GridContextMenuCustomItem): N.GridContextMenuCustomItem { return x }
export function o_GridContextMenuCustomItem(x: N.GridContextMenuCustomItem): O.GridContextMenuCustomItem { return x }
export function i_GridContextMenuItemName(x: O.GridContextMenuItemName): N.GridContextMenuItemName { return x }
export function o_GridContextMenuItemName(x: N.GridContextMenuItemName): O.GridContextMenuItemName { return x }
export function i_GridContextMenuEntry(x: O.GridContextMenuEntry): N.GridContextMenuEntry { return x }
export function o_GridContextMenuEntry(x: N.GridContextMenuEntry): O.GridContextMenuEntry { return x }
export function i_GridCellNote(x: O.GridCellNote): N.GridCellNote { return x }
export function o_GridCellNote(x: N.GridCellNote): O.GridCellNote { return x }
export function i_GridCellNoteChange(x: O.GridCellNoteChange): N.GridCellNoteChange { return x }
export function o_GridCellNoteChange(x: N.GridCellNoteChange): O.GridCellNoteChange { return x }
export function i_GridExportNote(x: O.GridExportNote): N.GridExportNote { return x }
export function o_GridExportNote(x: N.GridExportNote): O.GridExportNote { return x }
export function i_GridRowHeightContext(x: O.GridRowHeightContext): N.GridRowHeightContext { return x }
export function o_GridRowHeightContext(x: N.GridRowHeightContext): O.GridRowHeightContext { return x }
export function i_GridEditMode(x: O.GridEditMode): N.GridEditMode { return x }
export function o_GridEditMode(x: N.GridEditMode): O.GridEditMode { return x }
export function i_GridRowValidationResult(x: O.GridRowValidationResult): N.GridRowValidationResult { return x }
export function o_GridRowValidationResult(x: N.GridRowValidationResult): O.GridRowValidationResult { return x }
export function i_GridRowEditParams(x: O.GridRowEditParams<Row>): N.GridRowEditParams<Row> { return x }
export function o_GridRowEditParams(x: N.GridRowEditParams<Row>): O.GridRowEditParams<Row> { return x }
export function i_GridRowEditStopParams(x: O.GridRowEditStopParams<Row>): N.GridRowEditStopParams<Row> { return x }
export function o_GridRowEditStopParams(x: N.GridRowEditStopParams<Row>): O.GridRowEditStopParams<Row> { return x }
export function i_GridStopRowEditOptions(x: O.GridStopRowEditOptions): N.GridStopRowEditOptions { return x }
export function o_GridStopRowEditOptions(x: N.GridStopRowEditOptions): O.GridStopRowEditOptions { return x }
export function i_GridAdvancedFilter(x: O.GridAdvancedFilter): N.GridAdvancedFilter { return x }
export function o_GridAdvancedFilter(x: N.GridAdvancedFilter): O.GridAdvancedFilter { return x }
export function i_GridAdvancedFilterGroup(x: O.GridAdvancedFilterGroup): N.GridAdvancedFilterGroup { return x }
export function o_GridAdvancedFilterGroup(x: N.GridAdvancedFilterGroup): O.GridAdvancedFilterGroup { return x }
export function i_GridAdvancedFilterItem(x: O.GridAdvancedFilterItem): N.GridAdvancedFilterItem { return x }
export function o_GridAdvancedFilterItem(x: N.GridAdvancedFilterItem): O.GridAdvancedFilterItem { return x }
export function i_GridAdvancedFilterCondition(x: O.GridAdvancedFilterCondition): N.GridAdvancedFilterCondition { return x }
export function o_GridAdvancedFilterCondition(x: N.GridAdvancedFilterCondition): O.GridAdvancedFilterCondition { return x }
export function i_GridPrintOptions(x: O.GridPrintOptions): N.GridPrintOptions { return x }
export function o_GridPrintOptions(x: N.GridPrintOptions): O.GridPrintOptions { return x }
export function i_GridPrintScope(x: O.GridPrintScope): N.GridPrintScope { return x }
export function o_GridPrintScope(x: N.GridPrintScope): O.GridPrintScope { return x }
export function i_GridPrintStatus(x: O.GridPrintStatus): N.GridPrintStatus { return x }
export function o_GridPrintStatus(x: N.GridPrintStatus): O.GridPrintStatus { return x }
export function i_GridPrintResult(x: O.GridPrintResult): N.GridPrintResult { return x }
export function o_GridPrintResult(x: N.GridPrintResult): O.GridPrintResult { return x }
export function i_ScrollHintOptions(x: O.ScrollHintOptions<Row>): N.ScrollHintOptions<Row> { return x }
export function o_ScrollHintOptions(x: N.ScrollHintOptions<Row>): O.ScrollHintOptions<Row> { return x }
export function i_ScrollHintTrigger(x: O.ScrollHintTrigger): N.ScrollHintTrigger { return x }
export function o_ScrollHintTrigger(x: N.ScrollHintTrigger): O.ScrollHintTrigger { return x }
export function i_ScrollHintRenderArgs(x: O.ScrollHintRenderArgs<Row>): N.ScrollHintRenderArgs<Row> { return x }
export function o_ScrollHintRenderArgs(x: N.ScrollHintRenderArgs<Row>): O.ScrollHintRenderArgs<Row> { return x }
export function i_NumberFormatterOptions(x: O.NumberFormatterOptions): N.NumberFormatterOptions { return x }
export function o_NumberFormatterOptions(x: N.NumberFormatterOptions): O.NumberFormatterOptions { return x }
export function i_NumberParserOptions(x: O.NumberParserOptions): N.NumberParserOptions { return x }
export function o_NumberParserOptions(x: N.NumberParserOptions): O.NumberParserOptions { return x }
