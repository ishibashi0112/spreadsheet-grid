// 擬似 AI の決まった答え(利用者の文 → GridAskAnswer の形)
const base = { filters: [], sort: null, search: null, hide: [], show: [], unsupported: null }

export const askAnswers: Record<string, unknown> = {
  '関東の S ランク': {
    ...base,
    mode: 'replace',
    filters: [
      { column: 'region', op: 'equals', value: '関東', values: null, to: null },
      { column: 'rank', op: 'in', value: null, values: ['S'], to: null },
    ],
  },
  '売上が多い順': { ...base, mode: 'refine', sort: [{ column: 'annualSales', direction: 'desc' }] },
  'さらに従業員 100 人以上': {
    ...base,
    mode: 'refine',
    filters: [{ column: 'employees', op: '>=', value: '100', values: null, to: null }],
  },
  '条件を全部消して': { ...base, mode: 'replace' },
  '製造業だけ': {
    ...base,
    mode: 'replace',
    filters: [{ column: 'industry', op: 'in', value: null, values: ['製造'], to: null }],
  },
}
