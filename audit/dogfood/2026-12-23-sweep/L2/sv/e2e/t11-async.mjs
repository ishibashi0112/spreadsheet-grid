// 非同期の行 + 最初から後から読む機能
import { readFileSync } from 'node:fs'
import { open, waitGrid, sleep, short, solidNotices } from './lib.mjs'
const BASE = process.env.BASE ?? 'http://localhost:4303'
const path = process.argv[2] ?? '/?page=async'
const { browser, context, page, consoleMsgs, errors, requests } = await open('/__none')
await context.addInitScript({ content: readFileSync(new URL('./timeline.js', import.meta.url), 'utf8') })
requests.length = 0
await page.goto(BASE + path)
await sleep(600)
console.log('at 600ms: fallback', await page.locator('#async-fallback').count(), 'roots', await page.locator('.ssg-root').count())
await waitGrid(page, 30000)
await sleep(1500)
console.log('timeline', JSON.stringify(await page.evaluate(() => window.__timeline)))
console.log('log', JSON.stringify(await page.evaluate(() => window.__log)))
console.log('feature chunks', requests.filter((u) => /lazy-chunks\/(?!chunk-)|assets\//.test(u)).map((u) => short(u).replace(/.*\//, '')))
console.log('pager', await page.locator('.ssg-pager').count(), 'total', await page.locator('.ssg-total-row').count())
// 編集 → 取り直し → 状態
await page.evaluate(() => { const g = window.__async.grid(); g.setActiveCell({ row: 1, col: 1 }); g.focus() })
await page.keyboard.type('AsyncEdit'); await page.keyboard.press('Enter'); await sleep(500)
console.log('edited cell text', await page.locator('.ssg-root [role="row"][aria-rowindex="3"] [role="gridcell"]').allInnerTexts().catch(() => []))
await page.evaluate(() => window.__async.grid().setPage(2))
await sleep(300)
await page.click('#btn-refetch')
await sleep(300)
console.log('during refetch: pending', await page.locator('#pending').innerText(), 'fallback', await page.locator('#async-fallback').count(), 'roots', await page.locator('.ssg-root').count())
await sleep(2500)
console.log('after refetch: page', JSON.stringify(await page.evaluate(() => window.__async.grid().getPageInfo())), 'row2 text', await page.locator('.ssg-root [role="row"][aria-rowindex="3"] [role="gridcell"]').allInnerTexts().catch(() => []))
console.log('notices', JSON.stringify(solidNotices(consoleMsgs).map((m) => m.text.split('\n').slice(0, 2).join(' '))), errors)
await page.screenshot({ path: '/tmp/dogfood-lazy/solid-vite-shots/11-async.png' })
await browser.close()