import type * as O from 'old/ai'; import type * as N from 'new/ai'
interface Row { id: number; name: string; at: Date; who: { id: number } }
export function v_GridAskBar(x: typeof N.GridAskBar): typeof O.GridAskBar { return x }
export function i_GridAskBarProps(x: O.GridAskBarProps<Row>): N.GridAskBarProps<Row> { return x }
export function o_GridAskBarProps(x: N.GridAskBarProps<Row>): O.GridAskBarProps<Row> { return x }
export function v_useGridAsk(x: typeof N.useGridAsk): typeof O.useGridAsk { return x }
export function i_GridAsk(x: O.GridAsk): N.GridAsk { return x }
export function o_GridAsk(x: N.GridAsk): O.GridAsk { return x }
export function i_GridAskApplyEvent(x: O.GridAskApplyEvent): N.GridAskApplyEvent { return x }
export function o_GridAskApplyEvent(x: N.GridAskApplyEvent): O.GridAskApplyEvent { return x }
export function i_GridAskSession(x: O.GridAskSession): N.GridAskSession { return x }
export function o_GridAskSession(x: N.GridAskSession): O.GridAskSession { return x }
export function i_GridAskTarget(x: O.GridAskTarget): N.GridAskTarget { return x }
export function o_GridAskTarget(x: N.GridAskTarget): O.GridAskTarget { return x }
export function i_UseGridAskOptions(x: O.UseGridAskOptions<Row>): N.UseGridAskOptions<Row> { return x }
export function o_UseGridAskOptions(x: N.UseGridAskOptions<Row>): O.UseGridAskOptions<Row> { return x }
export function i_UseGridAskResult(x: O.UseGridAskResult): N.UseGridAskResult { return x }
export function o_UseGridAskResult(x: N.UseGridAskResult): O.UseGridAskResult { return x }
export function v_createGridAskRequest(x: typeof N.createGridAskRequest): typeof O.createGridAskRequest { return x }
export function v_describeGridAskView(x: typeof N.describeGridAskView): typeof O.describeGridAskView { return x }
export function v_gridAskSystemPrompt(x: typeof N.gridAskSystemPrompt): typeof O.gridAskSystemPrompt { return x }
export function v_isGridAskColumnsChanged(x: typeof N.isGridAskColumnsChanged): typeof O.isGridAskColumnsChanged { return x }
export function v_isSameGridAskView(x: typeof N.isSameGridAskView): typeof O.isSameGridAskView { return x }
export function v_readGridAskAnswer(x: typeof N.readGridAskAnswer): typeof O.readGridAskAnswer { return x }
export function v_removeGridAskItem(x: typeof N.removeGridAskItem): typeof O.removeGridAskItem { return x }
export function i_GridAskAnswer(x: O.GridAskAnswer): N.GridAskAnswer { return x }
export function o_GridAskAnswer(x: N.GridAskAnswer): O.GridAskAnswer { return x }
export function i_GridAskFilter(x: O.GridAskFilter): N.GridAskFilter { return x }
export function o_GridAskFilter(x: N.GridAskFilter): O.GridAskFilter { return x }
export function i_GridAskItem(x: O.GridAskItem): N.GridAskItem { return x }
export function o_GridAskItem(x: N.GridAskItem): O.GridAskItem { return x }
export function i_GridAskOp(x: O.GridAskOp): N.GridAskOp { return x }
export function o_GridAskOp(x: N.GridAskOp): O.GridAskOp { return x }
export function i_GridAskOptions(x: O.GridAskOptions<Row>): N.GridAskOptions<Row> { return x }
export function o_GridAskOptions(x: N.GridAskOptions<Row>): O.GridAskOptions<Row> { return x }
export function i_GridAskRequest(x: O.GridAskRequest): N.GridAskRequest { return x }
export function o_GridAskRequest(x: N.GridAskRequest): O.GridAskRequest { return x }
export function i_GridAskResult(x: O.GridAskResult): N.GridAskResult { return x }
export function o_GridAskResult(x: N.GridAskResult): O.GridAskResult { return x }
export function i_GridAskSort(x: O.GridAskSort): N.GridAskSort { return x }
export function o_GridAskSort(x: N.GridAskSort): O.GridAskSort { return x }
export function v_useGridAgentTools(x: typeof N.useGridAgentTools): typeof O.useGridAgentTools { return x }
export function i_UseGridAgentToolsOptions(x: O.UseGridAgentToolsOptions<Row>): N.UseGridAgentToolsOptions<Row> { return x }
export function o_UseGridAgentToolsOptions(x: N.UseGridAgentToolsOptions<Row>): O.UseGridAgentToolsOptions<Row> { return x }
export function v_createGridAgentTools(x: typeof N.createGridAgentTools): typeof O.createGridAgentTools { return x }
export function v_registerGridAgentTools(x: typeof N.registerGridAgentTools): typeof O.registerGridAgentTools { return x }
export function i_GridAgentConfirmRequest(x: O.GridAgentConfirmRequest): N.GridAgentConfirmRequest { return x }
export function o_GridAgentConfirmRequest(x: N.GridAgentConfirmRequest): O.GridAgentConfirmRequest { return x }
export function i_GridAgentExecuteOptions(x: O.GridAgentExecuteOptions): N.GridAgentExecuteOptions { return x }
export function o_GridAgentExecuteOptions(x: N.GridAgentExecuteOptions): O.GridAgentExecuteOptions { return x }
export function i_GridAgentTarget(x: O.GridAgentTarget): N.GridAgentTarget { return x }
export function o_GridAgentTarget(x: N.GridAgentTarget): O.GridAgentTarget { return x }
export function i_GridAgentTool(x: O.GridAgentTool): N.GridAgentTool { return x }
export function o_GridAgentTool(x: N.GridAgentTool): O.GridAgentTool { return x }
export function i_GridAgentToolAnnotations(x: O.GridAgentToolAnnotations): N.GridAgentToolAnnotations { return x }
export function o_GridAgentToolAnnotations(x: N.GridAgentToolAnnotations): O.GridAgentToolAnnotations { return x }
export function i_GridAgentToolCall(x: O.GridAgentToolCall): N.GridAgentToolCall { return x }
export function o_GridAgentToolCall(x: N.GridAgentToolCall): O.GridAgentToolCall { return x }
export function i_GridAgentToolDefinition(x: O.GridAgentToolDefinition): N.GridAgentToolDefinition { return x }
export function o_GridAgentToolDefinition(x: N.GridAgentToolDefinition): O.GridAgentToolDefinition { return x }
export function i_GridAgentToolOutput(x: O.GridAgentToolOutput): N.GridAgentToolOutput { return x }
export function o_GridAgentToolOutput(x: N.GridAgentToolOutput): O.GridAgentToolOutput { return x }
export function i_GridAgentTools(x: O.GridAgentTools): N.GridAgentTools { return x }
export function o_GridAgentTools(x: N.GridAgentTools): O.GridAgentTools { return x }
export function i_GridAgentToolsOptions(x: O.GridAgentToolsOptions<Row>): N.GridAgentToolsOptions<Row> { return x }
export function o_GridAgentToolsOptions(x: N.GridAgentToolsOptions<Row>): O.GridAgentToolsOptions<Row> { return x }
export function i_GridAskLocaleText(x: O.GridAskLocaleText): N.GridAskLocaleText { return x }
export function o_GridAskLocaleText(x: N.GridAskLocaleText): O.GridAskLocaleText { return x }
