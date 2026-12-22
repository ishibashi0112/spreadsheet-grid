export type Order = {
  id: number
  customer: string
  item: string
  qty: number | null
  price: number
  status: 'open' | 'shipped' | 'hold'
  memo: string
}

const CUSTOMERS = ['青葉商事', '北星工業', '海鳴堂', '山吹物産', '東雲フーズ']
const ITEMS = ['ボルト M6', 'ナット M6', 'ワッシャー', '六角レンチ', '結束バンド', '養生テープ']

export function makeOrders(count: number): Order[] {
  return Array.from({ length: count }, (_, i) => ({
    id: i + 1,
    customer: CUSTOMERS[i % CUSTOMERS.length],
    item: ITEMS[i % ITEMS.length],
    qty: (i * 7) % 120,
    price: 80 + ((i * 37) % 900),
    status: (['open', 'shipped', 'hold'] as const)[i % 3],
    memo: i % 4 === 0 ? '至急' : '',
  }))
}

export const newOrder = (id: number): Order => ({ id, customer: '', item: '', qty: null, price: 0, status: 'open', memo: '' })
