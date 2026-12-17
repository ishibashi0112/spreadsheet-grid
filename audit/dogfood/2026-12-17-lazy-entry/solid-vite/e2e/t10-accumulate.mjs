// 1 つの表に機能を 1 つずつ全部足す(チェックボックスを押す)
import { open, waitGrid, sleep, short, solidNotices } from './lib.mjs'
const { browser, page, consoleMsgs, errors, requests } = await open('/')
await waitGrid(page)
await sleep(2500)
await page.evaluate(() => { window.__grid.setActiveCell({ row: 2, col: 1 }); window.__grid.focus() })
await page.keyboard.type('Acc'); await page.keyboard.press('Enter'); await sleep(300)
await page.evaluate(() => { window.__rootBefore = document.querySelector('.ssg-root'); window.__gridBefore = window.__grid })
const keys = await page.evaluate(() => [...document.querySelectorAll('[data-feature]')].map((e) => e.dataset.feature))
for (const k of keys) {
  const n = consoleMsgs.length
  requests.length = 0
  await page.click(`[data-feature="${k}"]`)
  await sleep(1800)
  const s = await page.evaluate(() => ({ same: window.__rootBefore === document.querySelector('.ssg-root') && window.__gridBefore === window.__grid, busy: !!document.querySelector('.ssg-root--loading'), canUndo: window.__grid.canUndo() }))
  const ns = solidNotices(consoleMsgs.slice(n))
  console.log(`${k}: same=${s.same} busy=${s.busy} canUndo=${s.canUndo} chunks=${requests.filter((u) => /lazy-chunks\/(?!chunk-)|assets\//.test(u)).map((u) => short(u).replace(/.*\//, '')).join(',')} ${ns.length ? 'NOTICES ' + ns.map((m) => m.text.split('\n')[0].slice(0, 200)).join(' | ') : ''}`)
}
await page.screenshot({ path: '/tmp/dogfood-lazy/solid-vite-shots/10-all.png' })
// 全部入りの状態で少し操作
const step = async (name, fn) => { const n = consoleMsgs.length; await fn(); await sleep(600); const ns = solidNotices(consoleMsgs.slice(n)); console.log(`-- ${name}: ${ns.length ? ns.map((m) => m.text.split('\n')[0].slice(0, 200)).join(' | ') : 'ok'}`) }
await step('scroll', async () => { await page.evaluate(() => window.__grid.setScrollPosition({ top: 3000 })) })
await step('edit text (row edit mode)', async () => { await page.evaluate(() => { window.__grid.startEditing(3, 1) }); await sleep(300); await page.keyboard.type('Z'); await page.keyboard.press('Enter') })
await step('find', async () => { await page.evaluate(() => window.__grid.openFind('ノート')); await sleep(300); await page.keyboard.press('Enter') })
await step('undo', async () => { await page.evaluate(() => window.__grid.undo()) })
await step('uncheck all', async () => { for (const k of keys) await page.click(`[data-feature="${k}"]`) })
console.log('after uncheck all: same', await page.evaluate(() => window.__rootBefore === document.querySelector('.ssg-root')), 'rows', await page.locator('.ssg-root [role="row"][aria-rowindex]').count())
console.log('errors', errors)
console.log('all notices', solidNotices(consoleMsgs).length)
await browser.close()