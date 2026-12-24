// 本物の AI の代わり。決まった文に、構造化出力(request.schema)の形で答える。
import type { GridAskAnswer, GridAskRequest } from '@ishibashi0112/spreadsheet-grid/ai'

export const askLog: GridAskRequest[] = []
;(globalThis as unknown as { __askLog: GridAskRequest[] }).__askLog = askLog

const base = (): GridAskAnswer => ({ mode: 'replace', filters: [], sort: null, search: null, hide: [], show: [], unsupported: null })

export async function mockAsk(request: GridAskRequest, signal: AbortSignal): Promise<GridAskAnswer> {
  askLog.push(request)
  await new Promise<void>((resolve, reject) => {
    const t = setTimeout(resolve, 500)
    signal.addEventListener('abort', () => {
      clearTimeout(t)
      reject(signal.reason)
    })
  })
  const text = request.text
  if (/東京.*取引中|Tokyo/i.test(text)) {
    return {
      ...base(),
      filters: [
        { column: 'prefecture', op: 'in', value: null, values: ['東京都'], to: null },
        { column: 'status', op: 'in', value: null, values: ['取引中'], to: null },
      ],
      sort: [{ column: 'annualSales', direction: 'desc' }],
    }
  }
  if (/ランク ?S|Rank S/i.test(text)) {
    return { ...base(), mode: 'refine', filters: [{ column: 'rank', op: 'in', value: null, values: ['S'], to: null }] }
  }
  if (/与信|Credit/i.test(text)) {
    // AI に見せていない列(columnHints: false)を指す答え。捨てられるはず。
    return { ...base(), filters: [{ column: 'creditLimit', op: '>=', value: '10000000', values: null, to: null }] }
  }
  if (/検索|search/i.test(text)) {
    return { ...base(), mode: 'refine', search: '山田' }
  }
  return { ...base(), unsupported: 'この頼みはモックでは扱えません' }
}
