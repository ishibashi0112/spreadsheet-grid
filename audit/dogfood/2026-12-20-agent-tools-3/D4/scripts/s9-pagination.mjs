// ページ送りの表: 最後に足す・ほかのページの行の後ろに足す・ほかのページの行を消す・hidden の数え方・メモ
import { open, waitHandle, call, short } from './lib.mjs'
const path = process.argv[2] ?? '/?pagination=1'
const { browser, page, consoleMessages } = await open(path)
await waitHandle(page)
await page.waitForTimeout(500)
const info = () => page.evaluate(() => ({ page: window.grid.getPageInfo(), active: window.grid.getActiveCell(), rows: window.__app.rows().length, shownKeys: Array.from(document.querySelectorAll('[data-pane="left"].ssg-body-row')).map((r) => Number(r.getAttribute('data-row-key'))).sort((a, b) => a - b).slice(-3) }))
console.log('0', short(await info()))
console.log('0 get_view page', short((await call(page, 'items_get_view', {})).out.view?.page))
// 1. 最後に足す(10 ページ目に入る)
const r1 = await call(page, 'items_add_rows', { rows: [{ cells: [{ column: 'name', value: 'end' }] }], before: null, after: null })
console.log('1 add end', short(r1.out), short(await info()))
// 2. 1 ページ目にいるときに 3 ページ目の行(キー 120)の後ろへ足す
await call(page, 'items_set_page', { page: 1, pageSize: null })
const r2 = await call(page, 'items_add_rows', { rows: [{ cells: [{ column: 'name', value: 'after120' }] }], before: null, after: 120 })
console.log('2 add after 120 (page 3)', short(r2.out), short(await info()))
// 3. 1 ページ目に戻って、5 ページ目の行(キー 230)を消す
await call(page, 'items_set_page', { page: 1, pageSize: null })
const r3 = await call(page, 'items_delete_rows', { rowKeys: [230] })
console.log('3 delete key 230 (page 5)', short(r3.out, 600), short(await info()))
// 4. ほかのページの行のメモ
const r4 = await call(page, 'items_set_notes', { notes: [{ rowKey: 400, column: 'name', text: '8 ページ目のメモ' }] })
console.log('4 note on page 8 row', short(r4.out), short(await info()))
// 5. read_rows の start はページの外も読める?
const r5 = await call(page, 'items_read_rows', { start: 395, count: 6, columns: ['name'] })
console.log('5 read_rows 395', short(r5.out, 1200))
// 6. ハンドルの insertRows を最後に(ページは変わる?)
await call(page, 'items_set_page', { page: 1, pageSize: null })
const r6 = await page.evaluate(() => window.grid.insertRows({ values: [{ name: 'handle end' }] }))
await page.waitForTimeout(300)
console.log('6 handle add end', short(r6), short(await info()))
await page.screenshot({ path: '/tmp/dogfood/D4-3-shots/s9-page.png' })
console.log('console', short(consoleMessages, 2000))
await browser.close()