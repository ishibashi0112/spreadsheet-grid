const { chromium } = require('playwright')
const { snapshot, ctrlClick, colHeaderBox } = require('./lib.cjs')
async function run(base, multi, two) {
  const browser = await chromium.launch()
  const page = await (await browser.newContext({ viewport: { width: 1400, height: 900 } })).newPage()
  await page.goto(base + `?nofail=1&multi=${multi}&f=newRow&n=50`)
  await page.waitForFunction(() => window.__grid && window.__rows().length > 0); await page.waitForTimeout(800)
  await page.mouse.click(...Object.values(await colHeaderBox(page, 'memo')))
  if (two) await ctrlClick(page, ...Object.values(await colHeaderBox(page, 'owner')))
  const s = await snapshot(page)
  // 行番号で 1 行 + Ctrl で全部: Ctrl+A
  await page.keyboard.press('Control+a'); const s2 = await snapshot(page)
  await browser.close()
  return s.bar.replace(/^.*?セル [A-Z]/, 'セル ') + ' || Ctrl+A: ' + s2.bar.replace(/^.*?セル [A-Z]/, 'セル ')
}
;(async () => {
  console.log('1.18  1col   :', await run('http://localhost:5783/', 0, false))
  console.log('cand  1col m0:', await run('http://localhost:5793/', 0, false))
  console.log('cand  1col m1:', await run('http://localhost:5793/', 1, false))
  console.log('cand  2col m1:', await run('http://localhost:5793/', 1, true))
})()
