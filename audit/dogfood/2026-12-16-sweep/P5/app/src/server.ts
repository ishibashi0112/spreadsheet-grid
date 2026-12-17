// ブラウザの中の擬似サーバー(入荷予定)
import { createArrivals, type Arrival } from './data'
import { note } from './debug'

const db: Arrival[] = createArrivals()
export const serverControl = { delayMin: 300, delayMax: 800, failNextSave: false, listCalls: 0, saveCalls: 0 }

const delay = () =>
  new Promise((r) => setTimeout(r, serverControl.delayMin + Math.random() * (serverControl.delayMax - serverControl.delayMin)))

export const api = {
  async list(warehouse: string): Promise<Arrival[]> {
    serverControl.listCalls++
    const call = serverControl.listCalls
    note(`server list#${call} start wh=${warehouse}`)
    await delay()
    const out = db.filter((r) => warehouse === 'すべて' || r.warehouse === warehouse).map((r) => ({ ...r }))
    note(`server list#${call} done n=${out.length}`)
    return out
  },
  async save(rows: Arrival[]): Promise<void> {
    serverControl.saveCalls++
    note(`server save start n=${rows.length}`)
    await delay()
    if (serverControl.failNextSave) {
      serverControl.failNextSave = false
      note('server save FAIL')
      throw new Error('保存に失敗しました(擬似)')
    }
    for (const row of rows) {
      const i = db.findIndex((r) => r.id === row.id)
      if (i >= 0) db[i] = { ...row }
    }
    note('server save done')
  },
  // 他の人の更新
  touch(id: number, received: number) {
    const i = db.findIndex((r) => r.id === id)
    if (i >= 0) db[i] = { ...db[i]!, received }
  },
  peek(id: number) {
    return db.find((r) => r.id === id)
  },
}
