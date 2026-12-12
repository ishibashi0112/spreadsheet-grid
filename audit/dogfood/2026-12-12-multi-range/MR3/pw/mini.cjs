const { chromium } = require('playwright')
const { ctrlClick } = require('./lib.cjs')
async function openMin(q) {
  const browser = await chromium.launch()
  const context = await browser.newContext({ viewport: { width: 900, height: 700 } })
  await context.grantPermissions(['clipboard-read', 'clipboard-write'], { origin: 'http://localhost:5793' })
  const page = await context.newPage()
  const logs = []
  page.on('console', (m) => logs.push(`[${m.type()}] ${m.text()}`))
  page.on('pageerror', (e) => logs.push(`[pageerror] ${e.message}`))
  await page.goto('http://localhost:5793/minimal.html?' + q)
  await page.waitForFunction(() => window.__grid)
  await page.waitForTimeout(500)
  return { browser, page, logs }
}
const cell = async (page, idx, col) => { const b = await page.locator(`.ssg-body-row[data-pane="center"][data-row-index="${idx}"] [data-ssg-col-key="${col}"]`).first().boundingBox(); return [b.x + b.width / 2, b.y + b.height / 2] }
const notice = (page) => page.evaluate(() => [...document.querySelectorAll('.ssg-grid-notice')].map((e) => { const r = e.getBoundingClientRect(); return `${e.textContent}@${Math.round(r.x)},${Math.round(r.y)}` }).join(' | '))
;(async () => {
  // 1) 既定(excelShortcuts なし)の Ctrl+X
  for (const q of ['', 'excel=1']) {
    const { browser, page } = await openMin(q)
    await page.mouse.click(...await cell(page, 0, 'name'))
    await ctrlClick(page, ...await cell(page, 3, 'qty'))
    await page.keyboard.press('Control+x'); await page.waitForTimeout(200)
    console.log(`[1] q="${q}" Ctrl+X notice:`, JSON.stringify(await notice(page)), 'ranges', (await page.evaluate(() => window.__grid.getSelectionRanges())).length)
    await browser.close()
  }
  // 2) グループ行がアクティブセルのときの案内
  {
    const { browser, page } = await openMin('group=1')
    await page.mouse.click(...await cell(page, 2, 'name'))
    await ctrlClick(page, ...await cell(page, 0, 'qty'))
    await page.keyboard.press('Control+c'); await page.waitForTimeout(200)
    const act = await page.evaluate(() => { const r = document.querySelector('.ssg-active-cell-overlay').getBoundingClientRect(); return `${Math.round(r.x)},${Math.round(r.y)} h${Math.round(r.height)}` })
    console.log('[2] group-row active', act, 'notice', await notice(page))
    await page.screenshot({ path: '../shots/mini-group-notice.png' })
    await browser.close()
  }
  // 3) 入力行: 単独で貼る / 範囲を足して貼る
  for (const multi of [false, true]) {
    const { browser, page } = await openMin('newRow=1')
    await page.evaluate(() => navigator.clipboard.writeText('入力'))
    const nr = async (col) => { const b = await page.locator(`.ssg-body-row[data-pane="center"][data-ssg-new-row] [data-ssg-col-key="${col}"]`).first().boundingBox(); return [b.x + b.width / 2, b.y + b.height / 2] }
    await page.evaluate(() => window.__grid.scrollToBottom()); await page.waitForTimeout(300)
    if (multi) { await page.mouse.click(...await cell(page, 15, 'name')); await ctrlClick(page, ...await nr('name')) }
    else await page.mouse.click(...await nr('name'))
    const before = await page.evaluate(() => window.__rows().length)
    await page.keyboard.press('Control+v'); await page.waitForTimeout(400)
    const after = await page.evaluate(() => window.__rows().length)
    const last = await page.evaluate(() => window.__rows().at(-1))
    const r16 = await page.evaluate(() => window.__rows()[15].name)
    console.log(`[3] multi=${multi} ranges ${JSON.stringify(await page.evaluate(() => window.__grid.getSelectionRanges()))} rows ${before}->${after} last ${JSON.stringify(last)} row16.name=${r16}`)
    await browser.close()
  }
})()
