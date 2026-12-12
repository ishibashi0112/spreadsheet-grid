const { chromium } = require('playwright')
const { snapshot, ctrlClick, colHeaderBox, rowHeaderBox } = require('./lib.cjs')
async function run(f, two, prep) {
  const browser = await chromium.launch()
  const page = await (await browser.newContext({ viewport: { width: 1400, height: 900 } })).newPage()
  await page.goto(`http://localhost:5793/?nofail=1&f=${f}&n=2000`)
  await page.waitForFunction(() => window.__grid && window.__rows().length > 0); await page.waitForTimeout(800)
  if (prep) await prep(page)
  await page.mouse.click(...Object.values(await colHeaderBox(page, 'memo')))
  if (two) await ctrlClick(page, ...Object.values(await colHeaderBox(page, 'owner')))
  const s = await snapshot(page)
  await browser.close()
  return s.bar.replace(/^.*?(データの個数)/, '$1').replace(/セル [A-Z0-9]+範囲/, ' 範囲')
}
const closeFirstGroup = async (page) => { await page.locator('.ssg-body-row[data-pane="center"][data-row-index="0"] .ssg-group-toggle').click(); await page.waitForTimeout(300) }
const closeTree = async (page) => { await page.locator('.ssg-body-row[data-pane="center"][data-row-key="D-営業一部"] .ssg-tree-toggle').click(); await page.waitForTimeout(300) }
;(async () => {
  for (const [f, prep] of [['group', closeFirstGroup], ['tree', closeTree], ['label', null], ['pinnedRows,total', null], ['span', null]]) {
    console.log(f.padEnd(16), '1col:', await run(f, false, prep))
    console.log(''.padEnd(16), '2col:', await run(f, true, prep))
  }
})()
