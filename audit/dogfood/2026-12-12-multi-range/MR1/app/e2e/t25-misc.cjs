const L = require('./lib.cjs')
const show = async (page, label) => { const s = await L.snapshot(page); console.log(label.padEnd(34), s.ranges.map(L.fmtRange).join(' '), '| active', JSON.stringify(s.active), '| bar', s.bar.filter((b) => b.startsWith('範囲') || b.includes('セル /')).join(' ')); return s }
const dump = async (page, from) => { const log = await page.evaluate(() => window.__app.log); for (const e of log.slice(from)) console.log('   diff', e.diffs.map((d) => `${d.id}.${d.key}: ${JSON.stringify(d.from)} -> ${JSON.stringify(d.to)}`).join('; ')); return log.length }
;(async () => {
  const { browser, page, logs } = await L.open()
  let n = 0
  // 1. 編集中に Ctrl+クリック
  await L.click(page, 'EX-00001', 'applicant'); await L.click(page, 'EX-00003', 'dept', ['Control'])
  const p = await L.cellCenter(page, 'EX-00002', 'applicant'); await page.mouse.dblclick(p.x, p.y); await page.waitForTimeout(150)
  await page.keyboard.type('EDITED')
  await L.click(page, 'EX-00006', 'date', ['Control']); await page.waitForTimeout(200)
  n = await dump(page, n); await show(page, '1 ctrl+click while editing')
  console.log('   editor open?', await page.evaluate(() => !!document.querySelector('.ssg-cell-editor')))
  // 3. 角(#)を Ctrl+クリック
  await page.keyboard.press('Escape'); await L.click(page, 'EX-00001', 'applicant')
  const corner = await page.locator('.ssg-corner-cell').boundingBox()
  await L.clickAt(page, { x: corner.x + 10, y: corner.y + 10 }, ['Control']); await show(page, '3 ctrl+corner')
  // 4. 行番号を Ctrl+ドラッグ
  await page.keyboard.press('Escape'); await L.click(page, 'EX-00001', 'applicant')
  const a = await L.rowHeader(page, 'EX-00004'), b = await L.rowHeader(page, 'EX-00007')
  await page.keyboard.down('Control'); await page.mouse.move(a.x, a.y); await page.mouse.down(); await page.mouse.move(b.x, b.y, { steps: 5 }); await page.mouse.up(); await page.keyboard.up('Control'); await page.waitForTimeout(100)
  await show(page, '4 ctrl+drag rowheaders 4-7')
  // 列見出しを Ctrl+ドラッグ
  const h1 = await L.colHeader(page, 'dept'), h2 = await L.colHeader(page, 'account')
  await page.keyboard.down('Control'); await page.mouse.move(h1.x, h1.y); await page.mouse.down(); await page.mouse.move(h2.x, h2.y, { steps: 5 }); await page.mouse.up(); await page.keyboard.up('Control'); await page.waitForTimeout(100)
  await show(page, '4b ctrl+drag colheaders C-E')
  // 固定列の見出し
  await L.clickAt(page, await L.colHeader(page, 'note'), ['Control']); await show(page, '4c ctrl+colheader note(pinned R)')
  await L.clickAt(page, await L.colHeader(page, 'id'), ['Control']); await show(page, '4d ctrl+colheader id(pinned L)')
  // 5. チェックボックスを Ctrl+クリック
  await page.keyboard.press('Escape'); await L.click(page, 'EX-00001', 'applicant')
  n = await page.evaluate(() => window.__app.log.length)
  const cb = await page.locator('[data-row-key="EX-00003"] [data-ssg-col-key="approved"] [role="checkbox"]').boundingBox()
  await L.clickAt(page, { x: cb.x + cb.width / 2, y: cb.y + cb.height / 2 }, ['Control']); await page.waitForTimeout(150)
  n = await dump(page, n); await show(page, '5 ctrl+click checkbox')
  // 6. Shift+Ctrl+クリック(Excel: 最後の範囲を広げる)
  await page.keyboard.press('Escape'); await L.click(page, 'EX-00001', 'applicant'); await L.click(page, 'EX-00004', 'dept', ['Control'])
  await L.click(page, 'EX-00006', 'date', ['Control', 'Shift']); await show(page, '6 ctrl+shift+click')
  // 7. Ctrl+右クリック(範囲の外)で範囲が変わらないか
  const r = await L.cellCenter(page, 'EX-00010', 'amount'); await page.keyboard.down('Control'); await page.mouse.click(r.x, r.y, { button: 'right' }); await page.keyboard.up('Control'); await page.waitForTimeout(150)
  await show(page, '7 ctrl+rightclick outside'); await page.keyboard.press('Escape')
  console.log(logs.join('\n'))
  await browser.close()
})()
