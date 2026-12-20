// 確認の画面: 止める(signal)・断る・聞いている間に人が変える・並べて呼ぶ(await なし)・待っている呼び出しを止める
import { open, waitHandle, call, short } from './lib.mjs'
const path = process.argv[2] ?? '/'
const { browser, page, consoleMessages } = await open(path)
await waitHandle(page)
await page.waitForTimeout(500)
await page.evaluate(() => window.__app.setConfirmMode('manual'))
const rowsLen = () => page.evaluate(() => window.__app.rows().length)

// 1. add_rows を聞いている間に止める
await page.evaluate(() => {
  window.__ctl = new AbortController()
  window.__p1 = window.agentTools.execute('items_add_rows', { rows: [{ cells: [{ column: 'name', value: 'abort' }] }], before: null, after: null }, { signal: window.__ctl.signal })
})
await page.waitForSelector('[data-testid="confirm"]')
console.log('1 dialog shown; createRow', await page.evaluate(() => window.__app.createRowCalls()))
const t0 = Date.now()
await page.evaluate(() => window.__ctl.abort())
const p1 = await page.evaluate(() => window.__p1)
console.log('1 aborted ->', Date.now() - t0, 'ms', short(p1), 'dialog', await page.locator('[data-testid="confirm"]').count(), 'rows', await rowsLen())
console.log('1 record', short(await page.evaluate(() => window.__app.confirms.at(-1)), 400))

// 2. いいえ
await page.evaluate(() => {
  window.__p2 = window.agentTools.execute('items_delete_rows', { rowKeys: [2] })
})
await page.waitForSelector('[data-testid="confirm"]')
await page.click('[data-testid="confirm-no"]')
console.log('2 no ->', short(await page.evaluate(() => window.__p2)), 'rows', await rowsLen())

// 3. 聞いている間に人が行の値を直す(delete_rows)
await page.evaluate(() => {
  window.__p3 = window.agentTools.execute('items_delete_rows', { rowKeys: [6] })
})
await page.waitForSelector('[data-testid="confirm"]')
await page.evaluate(() => window.grid.setCellValues([{ rowKey: 6, columnKey: 'memo', value: '人が直した' }]))
await page.waitForTimeout(200)
await page.click('[data-testid="confirm-yes"]')
console.log('3 changed while asked ->', short(await page.evaluate(() => window.__p3)), 'rows', await rowsLen())

// 3b. 聞いている間に人が見せない列(原価)だけを直す
await page.evaluate(() => {
  window.__p3b = window.agentTools.execute('items_delete_rows', { rowKeys: [7] })
})
await page.waitForSelector('[data-testid="confirm"]')
await page.evaluate(() => window.grid.setCellValues([{ rowKey: 7, columnKey: 'cost', value: 99 }]))
await page.waitForTimeout(200)
await page.click('[data-testid="confirm-yes"]')
console.log('3b hidden col changed while asked ->', short(await page.evaluate(() => window.__p3b)), 'rows', await rowsLen(), 'row7', short(await page.evaluate(() => window.__app.rows().find((r) => r.id === 7))))

// 4. 聞いている間に人がメモを書く(set_notes)
await page.evaluate(() => {
  window.__p4 = window.agentTools.execute('items_set_notes', { notes: [{ rowKey: 8, column: 'name', text: 'AI のメモ' }] })
})
await page.waitForSelector('[data-testid="confirm"]')
await page.evaluate(() => window.grid.setCellNotes([{ rowKey: 8, columnKey: 'name', text: '人のメモ' }]))
await page.waitForTimeout(200)
await page.click('[data-testid="confirm-yes"]')
console.log('4 note changed while asked ->', short(await page.evaluate(() => window.__p4)), short(await page.evaluate(() => window.grid.getCellNotes().filter((n) => n.rowKey === 8))))

// 5. 聞いている間に人が行を足す(add_rows の位置の行の前に)→ 足す位置
await page.evaluate(() => {
  window.__p5 = window.agentTools.execute('items_add_rows', { rows: [{ cells: [{ column: 'name', value: 'after-20' }] }], before: null, after: 20 })
})
await page.waitForSelector('[data-testid="confirm"]')
await page.evaluate(() => window.grid.deleteRows([20]))
await page.waitForTimeout(200)
await page.click('[data-testid="confirm-yes"]')
console.log('5 anchor deleted while asked ->', short(await page.evaluate(() => window.__p5)), 'rows', await rowsLen())

// 6. 並べて呼ぶ(await なし): add → delete(足した行のキーは分からないので既存)→ set_notes。確認は 3 回、順に出る?
await page.evaluate(() => {
  window.__order = []
  const t = window.agentTools
  window.__p6 = Promise.all([
    t.execute('items_add_rows', { rows: [{ cells: [{ column: 'name', value: 'q1' }] }], before: null, after: null }).then((r) => (window.__order.push('add'), r)),
    t.execute('items_delete_rows', { rowKeys: [30] }).then((r) => (window.__order.push('delete'), r)),
    t.execute('items_set_notes', { notes: [{ rowKey: 31, column: 'name', text: 'q3' }] }).then((r) => (window.__order.push('notes'), r)),
  ])
})
for (let i = 0; i < 3; i += 1) {
  await page.waitForSelector('[data-testid="confirm"]')
  const tool = await page.evaluate(() => window.__app.confirms.at(-1).tool)
  const dialogs = await page.locator('[data-testid="confirm"]').count()
  console.log('6 dialog', i, tool, 'dialogs on screen', dialogs)
  await page.click('[data-testid="confirm-yes"]')
  await page.waitForTimeout(100)
}
console.log('6 results', short(await page.evaluate(() => window.__p6.then((r) => r.map((x) => x.ok)))), 'order', short(await page.evaluate(() => window.__order)))

// 7. 確認を待っている間に、後ろに並んだ呼び出しを止める
await page.evaluate(() => {
  window.__ctl7 = new AbortController()
  window.__t7 = {}
  window.__p7a = window.agentTools.execute('items_delete_rows', { rowKeys: [40] }).then((r) => ((window.__t7.a = performance.now()), r))
  window.__p7b = window.agentTools
    .execute('items_get_view', {}, { signal: window.__ctl7.signal })
    .then((r) => ((window.__t7.b = performance.now()), r))
})
await page.waitForSelector('[data-testid="confirm"]')
await page.evaluate(() => {
  window.__t7.abort = performance.now()
  window.__ctl7.abort()
})
await page.waitForTimeout(800)
const settledB = await page.evaluate(() => window.__t7.b !== undefined)
console.log('7 queued call settled before the first finished?', settledB)
await page.click('[data-testid="confirm-yes"]')
console.log('7 results', short(await page.evaluate(async () => [await window.__p7a, await window.__p7b].map((r) => ({ ok: r.ok, error: r.error })))), short(await page.evaluate(() => ({ waitedMs: Math.round(window.__t7.b - window.__t7.abort) }))))

console.log('confirm records', await page.evaluate(() => window.__app.confirms.length))
console.log('console', short(consoleMessages, 2000))
await browser.close()