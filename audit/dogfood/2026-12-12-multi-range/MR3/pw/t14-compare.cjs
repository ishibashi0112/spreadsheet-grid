// multiRangeSelection を書かない表: 候補(multi=0)と公開版 1.18.0 を同じ操作で比べる
const { chromium } = require('playwright')
const { cellBox, ctrlClick, ctrlDrag, drag, snapshot, rowHeaderBox, colHeaderBox, visibleRowKeys } = require('./lib.cjs')
async function run(base, query) {
  const browser = await chromium.launch()
  const context = await browser.newContext({ viewport: { width: 1400, height: 900 } })
  await context.grantPermissions(['clipboard-read', 'clipboard-write'], { origin: base })
  const page = await context.newPage()
  const logs = []
  page.on('console', (m) => logs.push(`[${m.type()}] ${m.text()}`))
  page.on('pageerror', (e) => logs.push(`[pageerror] ${e.message}`))
  await page.goto(base + '?nofail=1&multi=0&' + query)
  await page.waitForFunction(() => window.__grid && window.__rows && window.__rows().length > 0, null, { timeout: 60000 })
  await page.waitForTimeout(800)
  const out = []
  const rec = async (label) => { const s = await snapshot(page); out.push(`${label}: ${JSON.stringify(s.ranges)} | ${s.bar} | aria ${s.selectedCount} | overlays ${s.overlays.map((o) => o.cls.replace('ssg-selection-overlay', 'O') + o.rect.join(',')).join(';')}`) }
  const vis = await visibleRowKeys(page)
  const k = (i) => vis[i].key
  await page.mouse.click(...Object.values(await cellBox(page, k(0), 'date'))); await rec('click')
  await ctrlClick(page, ...Object.values(await cellBox(page, k(2), 'amount'))); await rec('ctrl-click')
  await ctrlDrag(page, await cellBox(page, k(4), 'dept'), await cellBox(page, k(6), 'account')); await rec('ctrl-drag')
  await ctrlClick(page, ...Object.values(await rowHeaderBox(page, k(8)))); await rec('ctrl-rowheader')
  await ctrlClick(page, ...Object.values(await colHeaderBox(page, 'memo'))); await rec('ctrl-colheader')
  await drag(page, await cellBox(page, k(1), 'date'), await cellBox(page, k(3), 'account')); await rec('drag')
  await ctrlClick(page, ...Object.values(await cellBox(page, k(2), 'dept'))); await rec('ctrl-click-inside')
  await drag(page, await cellBox(page, k(1), 'date'), await cellBox(page, k(3), 'account'))
  await page.keyboard.down('Control'); await page.keyboard.press('c'); await page.keyboard.up('Control'); await page.waitForTimeout(300)
  out.push('clip: ' + JSON.stringify(await page.evaluate(() => navigator.clipboard.readText())))
  await page.keyboard.press('Delete'); await page.waitForTimeout(400)
  out.push('delete: ' + JSON.stringify((await page.evaluate(() => window.__diff())).map((c) => `${c.id}.${c.key}`)))
  await page.keyboard.press('Control+z'); await page.waitForTimeout(300); await rec('undo')
  // Shift+クリック、Esc
  await page.keyboard.down('Shift'); await page.mouse.click(...Object.values(await cellBox(page, k(6), 'owner'))); await page.keyboard.up('Shift'); await rec('shift-click')
  await page.keyboard.press('Escape'); await rec('esc')
  out.push('logs: ' + logs.filter((l) => !l.includes('vite') && !l.includes('DevTools')).join(' / '))
  await browser.close()
  return out
}
;(async () => {
  const q = process.argv[2] || 'n=20000'
  const a = await run('http://localhost:5793/', q)
  const b = await run('http://localhost:5783/', q)
  for (let i = 0; i < Math.max(a.length, b.length); i++) {
    if (a[i] === b[i]) console.log('SAME', a[i].slice(0, 160))
    else console.log('DIFF\n  cand:', a[i], '\n  1.18:', b[i])
  }
})()
