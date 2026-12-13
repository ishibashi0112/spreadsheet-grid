// 操作ごとに Solid の開発時の診断の数を数える(行の編集・高さ)
const { open, cellBox, installHelpers } = require('../pw/lib.cjs')
;(async () => {
  const url = process.argv[2] ?? 'http://localhost:5805/?rows=signal&fail=0'
  const { browser, page, consoleMsgs } = await open(url)
  await installHelpers(page)
  let seen = 0
  const step = async (label) => {
    await page.waitForTimeout(300)
    const news = consoleMsgs.slice(seen); seen = consoleMsgs.length
    const d = {}
    for (const m of news) { const mm = m.match(/\[([A-Z_]+)\] effect "([^"]+)"[^:]*: it wrote "([^"]+)"/); if (mm) d[mm[2] + '<-' + mm[3]] = (d[mm[2] + '<-' + mm[3]] ?? 0) + 1; else if (!/vite/.test(m)) d['other:' + m.slice(0, 80)] = 1 }
    console.log(label.padEnd(36), JSON.stringify(d))
  }
  await step('load')
  let b = await cellBox(page, 1, 'name'); await page.mouse.dblclick(b.x, b.y); await step('dblclick start')
  await page.keyboard.type('A'); await page.keyboard.press('Tab'); await step('type + Tab')
  await page.keyboard.press('Tab'); await step('Tab')
  await page.keyboard.press('Enter'); await step('Enter save')
  await page.keyboard.press('Control+Z'); await step('Ctrl+Z (row undo)')
  b = await cellBox(page, 2, 'inspector'); await page.mouse.dblclick(b.x, b.y); await page.keyboard.type('B'); await page.keyboard.press('Tab'); await step('start2 + Tab')
  await page.keyboard.press('Escape'); await step('Esc cancel')
  b = await cellBox(page, 3, 'note'); await page.mouse.dblclick(b.x, b.y); await page.keyboard.press('Control+A'); await page.keyboard.press('Delete'); await page.keyboard.press('Enter'); await step('validation error')
  await page.keyboard.type('x'); await step('type fixes error')
  await page.keyboard.press('Escape'); await step('Esc')
  b = await cellBox(page, 4, 'inspector'); await page.mouse.dblclick(b.x, b.y); await page.keyboard.type('C'); await page.keyboard.press('Tab')
  await page.evaluate(() => window.__rh5.grid().applyState({ sort: [{ columnKey: 'value', direction: 'desc' }] })); await step('sort while editing')
  await page.evaluate(() => window.__rh5.grid().stopRowEdit({ cancel: true })); await step('stopRowEdit cancel')
  await page.evaluate(() => window.__rh5.grid().applyState({ sort: [] })); await step('unsort')
  await page.evaluate(() => window.__rh5.grid().scrollToRow(300, { align: 'start' })); await step('scrollToRow 300')
  await page.evaluate(() => { for (const id of [250, 260]) window.__rh5.externalUpdate(id, { note: 'とても長い所見。'.repeat(12) }) }); await step('external: rows above taller')
  await page.click('[data-testid="toggle-compact"]'); await step('toggle compact (fn change)')
  await page.click('[data-testid="toggle-compact"]'); await step('toggle compact back')
  await page.click('[data-testid="toggle-edit"]'); await step('editMode -> cell')
  b = await cellBox(page, 305, 'inspector'); await page.mouse.dblclick(b.x, b.y); await page.keyboard.type('D'); await page.keyboard.press('Enter'); await step('cell edit commit')
  await page.click('[data-testid="toggle-edit"]'); await step('editMode -> row')
  await page.click('[data-testid="toggle-visible"]'); await page.click('[data-testid="toggle-visible"]'); await page.waitForSelector('.ssg-body-row[data-row-index]'); await step('Show off/on')
  await browser.close()
})()
