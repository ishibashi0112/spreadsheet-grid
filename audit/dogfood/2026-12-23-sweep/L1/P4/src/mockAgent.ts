// 本物の AI エージェントの代わり。決まった順に道具を呼ぶ: get_view → set_view → read_rows → set_cells。
import type { GridAgentTools } from '@ishibashi0112/spreadsheet-grid/ai'

export type AgentLog = { name: string; input: unknown; output: unknown }
export const agentResults: { name: string; output: unknown }[] = []
;(globalThis as unknown as { __agentResults: typeof agentResults }).__agentResults = agentResults

export async function runMockAgent(tools: GridAgentTools, lang: 'ja' | 'en'): Promise<string> {
  agentResults.length = 0
  const call = async (name: string, input: unknown) => {
    const output = await tools.execute(name, input)
    agentResults.push({ name, output })
    return output as Record<string, unknown>
  }
  const view = await call('customers_get_view', {})
  if (!view.ok) return 'get_view failed'
  const set = await call('customers_set_view', {
    mode: 'replace',
    filters: [{ column: 'status', op: 'in', value: null, values: ['休眠'], to: null }],
    sort: [{ column: 'lastOrderDate', direction: 'asc' }],
    search: null,
    hide: [],
    show: [],
  })
  if (!set.ok) return 'set_view failed'
  const read = await call('customers_read_rows', { start: 0, count: 5, columns: null })
  if (!read.ok) return 'read_rows failed'
  // 見せない列(creditLimit)を読もうとする
  await call('customers_read_rows', { start: 0, count: 2, columns: ['code', 'creditLimit'] })
  const rows = (read.rows as { key: string | number; cells: Record<string, string> }[]) ?? []
  const edits = rows.slice(0, 3).map((row) => ({ rowKey: row.key, column: 'note', value: lang === 'en' ? 'Dormant follow-up' : '休眠フォロー' }))
  // 見せない列へ書こうとする
  edits.push({ rowKey: rows[0]?.key ?? 1, column: 'creditLimit', value: '1' })
  const write = await call('customers_set_cells', { edits })
  return write.ok ? `wrote ${String(write.written)}` : `write failed ${JSON.stringify(write)}`
}
