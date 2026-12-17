// 非同期の行: 機能のファイルを読み始める時刻と、行が届く時刻
import { open, sleep, short, waitGrid } from './lib.mjs'
const BASE = process.env.BASE ?? 'http://localhost:4303'
const { browser, page } = await open('/__none')
const reqs = []
page.on('request', (r) => { const u = r.url(); if (/lazy-chunks\/(?!chunk-)|\/assets\/(find|pagination|totalRow|fillHandle)-/.test(u)) reqs.push(u) })
await page.exposeFunction('__req', () => 0)
await page.addInitScript(() => {
  window.__reqT = []
  const po = new PerformanceObserver((list) => { for (const e of list.getEntries()) window.__reqT.push({ name: e.name.replace(/.*\//, '').replace(/\?.*/, ''), start: Math.round(e.startTime), end: Math.round(e.responseEnd) }) })
  po.observe({ type: 'resource', buffered: true })
})
await page.goto(BASE + (process.argv[2] ?? '/?page=async'))
await waitGrid(page, 30000)
await sleep(1500)
const t = await page.evaluate(() => ({ log: window.__log, req: window.__reqT.filter((r) => /^(find|pagination|totalRow|fillHandle|dateTimeEditors)-/.test(r.name)) }))
console.log(JSON.stringify(t.log))
console.log(JSON.stringify(t.req))
await browser.close()