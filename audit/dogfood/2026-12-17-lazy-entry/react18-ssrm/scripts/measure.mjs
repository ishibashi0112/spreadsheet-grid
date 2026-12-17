// 本番のビルドで、ページを開いたときに読んだ JS の gzip と、表が出るまでの時間を測る
import { open, sleep, waitForGrid } from './lib.mjs'
import { readFileSync } from 'node:fs'
import { gzipSync } from 'node:zlib'
const distDir = process.argv[2]
const query = process.argv[3] ?? ''
const runs = Number(process.argv[4] ?? 3)
const results = []
for (let i = 0; i < runs; i++) {
  const files = new Set()
  const { browser, page } = await open({
    routes: async (p) => p.on('request', (r) => { const u = new URL(r.url()); if (u.pathname.endsWith('.js')) files.add(u.pathname) }),
  })
  await page.goto('http://localhost:4304/' + query)
  const t0 = await page.evaluate(() => performance.now())
  await page.waitForFunction(() => window.__app !== undefined)
  const firstGetRows = await page.waitForFunction(() => window.__app.stats.getRows > 0 ? performance.now() : null, null, { timeout: 20000, polling: 10 }).then((h) => h.jsonValue()).catch(() => null)
  await waitForGrid(page, 't2')
  const t2Shown = await page.evaluate(() => performance.now())
  let t1Shown = null
  if (!query.includes('not1')) {
    await page.waitForFunction(() => document.querySelector('[data-testid=t1] [role=row][data-row-index="0"] [data-ssg-col-key="code"]')?.textContent?.startsWith('ORD'), null, { timeout: 20000, polling: 10 })
    t1Shown = await page.evaluate(() => performance.now())
  }
  await sleep(3000)
  let gz = 0, raw = 0
  const list = []
  for (const f of files) {
    const buf = readFileSync(distDir + f)
    const g = gzipSync(buf, { level: 9 }).length
    gz += g; raw += buf.length
    list.push([f.replace('/assets/', ''), +(g / 1024).toFixed(2)])
  }
  results.push({ gzKB: +(gz / 1024).toFixed(2), files: files.size, firstGetRowsMs: firstGetRows && Math.round(firstGetRows), t1ShownMs: t1Shown && Math.round(t1Shown), t2ShownMs: Math.round(t2Shown), list: i === 0 ? list : undefined })
  await browser.close()
}
console.log(JSON.stringify(results, null, 1))
