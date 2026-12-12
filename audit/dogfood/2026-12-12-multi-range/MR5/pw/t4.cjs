// 行の差し替え(読み直す)と範囲・Solid の診断
const L = require('./lib.cjs')
const url = process.argv[2]
;(async () => {
  const { browser, page, logs } = await L.openApp(url)
  const c = (r, k) => L.cell(page, r, k)
  const pr = async (n) => { const s = await L.snap(page); console.log(n, '|', s.bar.replace(/^.*?セル /, 'セル '), '|', JSON.stringify(s.ranges), '| logs', logs.length) }
  await L.click(page, await c('S00002', 'store'))
  await L.click(page, await c('S00005', 'hours'), 'Control')
  await L.click(page, await c('S00008', 'memo'), 'Control')
  await pr('before reload')
  await page.getByRole('button', { name: '読み直す' }).click()
  await page.waitForTimeout(1500)
  await pr('after reload (same rows, new objects)')
  // 先頭に行を足す(端の行が変わる)
  await L.click(page, await c('S00002', 'store'))
  await L.click(page, await c('S00005', 'hours'), 'Control')
  await page.evaluate(() => window.__shift.selectRanges(window.__shift.getSelectionRanges()))
  await pr('selectRanges(getSelectionRanges())')
  console.log(logs.map((l) => l.slice(0, 300)).join('\n'))
  await browser.close()
})().catch((e) => { console.error(e); process.exit(1) })
