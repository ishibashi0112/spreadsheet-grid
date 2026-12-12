const { chromium } = require('playwright')
const { snapshot, ctrlClick } = require('./lib.cjs')
const cellByIdx = async (page, idx, col) => { const b = await page.locator(`.ssg-body-row[data-pane="center"][data-row-index="${idx}"] [data-ssg-col-key="${col}"]`).first().boundingBox(); return { x: b.x + b.width / 2, y: b.y + b.height / 2 } }
async function run(base, multi) {
  const browser = await chromium.launch()
  const page = await (await browser.newContext({ viewport: { width: 1400, height: 900 } })).newPage()
  await page.goto(base + `?nofail=1&multi=${multi}&f=group&n=20000`)
  await page.waitForFunction(() => window.__grid && window.__rows().length > 0); await page.waitForTimeout(800)
  await page.locator('.ssg-body-row[data-pane="center"][data-row-index="0"] .ssg-group-toggle').click(); await page.waitForTimeout(400)
  const a = await cellByIdx(page, 0, 'amount'), b = await cellByIdx(page, 3, 'amount')
  await page.mouse.move(a.x, a.y); await page.mouse.down(); await page.mouse.move(b.x, b.y, { steps: 5 }); await page.mouse.up()
  const s = await snapshot(page)
  let extra = ''
  if (multi) { await ctrlClick(page, ...Object.values(await cellByIdx(page, 1, 'owner'))); const s2 = await snapshot(page); extra = ' + ctrl owner(group row): ' + s2.bar }
  await browser.close()
  return s.bar + extra
}
;(async () => {
  console.log('cand multi=0:', await run('http://localhost:5793/', 0))
  console.log('1.18        :', await run('http://localhost:5783/', 0))
  console.log('cand multi=1:', await run('http://localhost:5793/', 1))
})()
