// 背の高い行の帯とエディタ、赤い枠(dpr 2)、ダーク
const L = require('./lib.cjs')
;(async () => {
  const { browser, page, consoleMsgs } = await L.open({ dpr: 2, path: process.env.P || '/' })
  // row index 1 = 72px(長い備考)
  const rr = await L.rowRect(page, 1)
  console.log('row1 rect', JSON.stringify(rr))
  await L.dblclickCell(page, 1, 'customer'); await page.waitForTimeout(150)
  await page.keyboard.press('Control+a'); await page.keyboard.press('Backspace'); await page.keyboard.press('Enter'); await page.waitForTimeout(250)
  const ed = await page.evaluate(() => { const e = document.querySelector('.ssg-cell-editor'); const r = e.getBoundingClientRect(); const c = document.querySelector('.ssg-body-row[data-row-index="1"] [data-ssg-col-key="customer"]').getBoundingClientRect(); return { editor: [r.x, r.y, r.width, r.height].map(Math.round), cell: [c.x, c.y, c.width, c.height].map(Math.round) } })
  console.log('editor vs cell', JSON.stringify(ed), 'strip', JSON.stringify(await L.stripInfo(page)))
  await page.screenshot({ path: '../shots/t18-tall-error-zoom.png', clip: { x: 0, y: 160, width: 1440, height: 200 } })
  // エラーの欄から出て(Tab)赤い枠だけ見えるか
  await page.keyboard.press('Tab'); await page.waitForTimeout(150)
  await page.screenshot({ path: '../shots/t18-error-frame.png', clip: { x: 150, y: 160, width: 500, height: 140 } })
  // 備考(複数行・右固定)の欄を開く
  await L.clickCell(page, 1, 'note'); await page.waitForTimeout(200)
  const ed2 = await page.evaluate(() => { const e = document.querySelector('.ssg-cell-editor'); if (!e) return null; const r = e.getBoundingClientRect(); return [r.x, r.y, r.width, r.height].map(Math.round) })
  console.log('note editor', JSON.stringify(ed2), 'strip', JSON.stringify(await L.stripInfo(page)))
  await page.screenshot({ path: '../shots/t18-note-editor.png', clip: { x: 900, y: 160, width: 540, height: 220 } })
  // ダーク
  await page.getByTestId('scheme-toggle').click(); await page.waitForTimeout(400)
  await page.screenshot({ path: '../shots/t18-dark.png' })
  const colors = await page.evaluate(() => { const row = document.querySelector('.ssg-body-row--row-editing'); const s = document.querySelector('[data-ssg-row-edit-strip]'); const err = document.querySelector('.ssg-body-cell--row-edit-error'); const cs = (e) => e && { bg: getComputedStyle(e).backgroundColor, color: getComputedStyle(e).color, border: getComputedStyle(e).borderColor, outline: getComputedStyle(e).outlineColor, boxShadow: getComputedStyle(e).boxShadow.slice(0, 60) }; return { row: cs(row), rowCell: cs(row && row.querySelector('[data-ssg-col-key="rep"]')), strip: cs(s), err: cs(err), root: getComputedStyle(document.querySelector('.ssg-root')).backgroundColor } })
  console.log('dark colors', JSON.stringify(colors))
  await page.keyboard.press('Escape'); await page.waitForTimeout(200)
  console.log('console', JSON.stringify(consoleMsgs.filter((m) => !/vite|DevTools/.test(m.text)).map((m) => m.text.slice(0, 160))))
  await browser.close()
})()
