const { chromium } = require('playwright')
const { snapshot, ctrlClick, colHeaderBox } = require('./lib.cjs')
async function run(base, f, two, prep, multi = 1) {
  const browser = await chromium.launch()
  const context = await browser.newContext({ viewport: { width: 1400, height: 900 } })
  await context.grantPermissions(['clipboard-read', 'clipboard-write'], { origin: base })
  const page = await context.newPage()
  await page.goto(`${base}?nofail=1&multi=${multi}&f=${f}&n=2000`)
  await page.waitForFunction(() => window.__grid && window.__rows().length > 0); await page.waitForTimeout(800)
  if (prep) await prep(page)
  await page.mouse.click(...Object.values(await colHeaderBox(page, 'memo')))
  if (two) await ctrlClick(page, ...Object.values(await colHeaderBox(page, 'amount')))
  const bar = (await snapshot(page)).bar.replace(/^.*?(データの個数)/, '$1').replace(/セル [A-Z0-9]+範囲/, ' 範囲')
  await page.keyboard.press('Control+c'); await page.waitForTimeout(400)
  const clipLines = (await page.evaluate(() => navigator.clipboard.readText())).split('\n').length
  const sel = await page.evaluate(() => window.__grid.getSelectedRows().length)
  const exp = await page.evaluate(() => window.__grid.getExportData({ scope: 'selection' }).rows.length)
  await page.keyboard.press('Delete'); await page.waitForTimeout(500)
  const d = await page.evaluate(() => { const d = window.__diff(); const by = {}; d.forEach((c) => (by[c.key] = (by[c.key] || 0) + 1)); return by })
  // 閉じた所の行が消されたか
  const hidden = await page.evaluate((f) => { const rows = window.__rows(); if (f === 'group') { const first = rows.filter((r) => r.dept === '人事部'); return first.filter((r) => r.memo === '').length + '/' + first.length } if (f === 'tree') { return rows.filter((r) => r.dept === '営業一部' && r.memo === '').length + '/' + rows.filter((r) => r.dept === '営業一部').length } return '' }, f)
  await browser.close()
  return `${bar} | copy ${clipLines} lines | getSelectedRows ${sel} | export ${exp} | delete ${JSON.stringify(d)} | hidden cleared ${hidden}`
}
const closeFirstGroup = async (page) => { await page.locator('.ssg-body-row[data-pane="center"][data-row-index="0"] .ssg-group-toggle').click(); await page.waitForTimeout(300) }
const closeTree = async (page) => { await page.locator('.ssg-body-row[data-pane="center"][data-row-key="D-営業一部"] .ssg-tree-toggle').click(); await page.waitForTimeout(300) }
;(async () => {
  console.log('group 1col cand :', await run('http://localhost:5793/', 'group', false, closeFirstGroup))
  console.log('group 1col 1.18 :', await run('http://localhost:5783/', 'group', false, closeFirstGroup, 0))
  console.log('group 2col cand :', await run('http://localhost:5793/', 'group', true, closeFirstGroup))
  console.log('tree  1col cand :', await run('http://localhost:5793/', 'tree', false, closeTree))
  console.log('tree  1col 1.18 :', await run('http://localhost:5783/', 'tree', false, closeTree, 0))
  console.log('tree  2col cand :', await run('http://localhost:5793/', 'tree', true, closeTree))
})()
