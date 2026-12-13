const { open, cellBox, installHelpers } = require('../pw/lib.cjs')
;(async () => {
  const url = process.argv[2] ?? 'http://localhost:5805/?rows=signal&fail=0'
  const { browser, page, consoleMsgs } = await open(url)
  await installHelpers(page)
  let seen = 0
  const step = async (label) => {
    await page.waitForTimeout(400)
    const news = consoleMsgs.slice(seen); seen = consoleMsgs.length
    const d = {}
    for (const m of news) { const mm = m.match(/\[([A-Z_]+)\] effect "([^"]+)"[^:]*: it wrote "([^"]+)"/); if (mm) d[mm[2] + '<-' + mm[3]] = (d[mm[2] + '<-' + mm[3]] ?? 0) + 1; else if (!/vite/.test(m)) d['other:' + m.slice(0, 100)] = 1 }
    console.log(label.padEnd(36), JSON.stringify(d))
  }
  const start = async (key, col, text) => { const b = await cellBox(page, key, col); await page.mouse.dblclick(b.x, b.y); await page.waitForTimeout(100); if (text) { await page.keyboard.press('Control+A'); await page.keyboard.type(text) } await page.keyboard.press('Tab') }
  await step('load')
  await start(10, 'inspector', 'F'); await page.evaluate(() => window.__rh5.grid().applyState({ filters: { columnFilters: { result: { kind: 'set', values: ['不良'] } } } })); await step('filter out (valid -> save)')
  await page.evaluate(() => window.__rh5.grid().applyState({ filters: { columnFilters: {} } })); await step('unfilter')
  await start(10, 'note', ''); await page.keyboard.press('Shift+Tab'); await page.keyboard.press('Shift+Tab'); await page.keyboard.press('Shift+Tab')
  const o = await page.$('[role="option"]:has-text("不良")'); if (o) await o.click()
  await page.evaluate(() => window.__rh5.grid().applyState({ filters: { columnFilters: { result: { kind: 'set', values: ['良'] } } } })); await step('filter out (invalid -> cancel)')
  await page.evaluate(() => window.__rh5.grid().applyState({ filters: { columnFilters: {} } })); await step('unfilter')
  await start(5, 'inspector', 'R'); await page.evaluate(() => window.__rh5.externalRemove(5)); await step('external remove editing row')
  await start(8, 'inspector', 'S'); await page.evaluate(() => window.__rh5.externalRemove(1)); await step('external remove row above')
  await page.keyboard.press('Enter'); await step('Enter save')
  await start(9, 'inspector', 'T'); await page.click('[data-testid="send"]'); await page.waitForTimeout(1200); await step('send (stopRowEdit)')
  await start(11, 'inspector', 'U'); await page.click('[data-testid="cancel-edit"]'); await step('cancel button (stopRowEdit cancel)')
  await start(12, 'inspector', 'V'); await page.evaluate(() => window.__rh5.externalRename(12, 99999)); await step('external rename key of editing row')
  await start(13, 'inspector', 'W'); await page.evaluate(() => window.__rh5.externalUpdate(13, { location: '屋上' })); await step('external update editing row')
  await page.keyboard.press('Enter'); await step('Enter save')
  await browser.close()
})()
