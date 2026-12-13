// セル単位(editMode="cell")でも validateRow が効くか: 確定・Delete・貼り付け・フィルハンドル無し
const { open, cellBox, installHelpers, events, editingCol } = require('./lib.cjs')
const base = process.argv[2] ?? 'http://localhost:5805/?rows=signal&fail=0&edit=cell'
const results = []
const check = (name, ok, detail) => { results.push(ok); console.log(`${ok ? 'OK ' : 'NG '} ${name}${detail !== undefined ? ' :: ' + JSON.stringify(detail) : ''}`) }
const notice = (page) => page.evaluate(() => [...document.querySelectorAll('.ssg-grid-notice')].map((e) => e.textContent.trim()).filter(Boolean))
;(async () => {
  const { browser, page, consoleMsgs } = await open(base)
  await installHelpers(page)
  await page.evaluate(() => window.__snap())
  // 1. 「不良」の行(key 3)の所見を空にして確定 → エディタが開いたまま
  let b = await cellBox(page, 3, 'note')
  await page.mouse.dblclick(b.x, b.y); await page.waitForTimeout(150)
  await page.keyboard.press('Control+A'); await page.keyboard.press('Delete')
  let n0 = await page.evaluate(() => window.__evCount())
  await page.keyboard.press('Enter'); await page.waitForTimeout(300)
  let ev = await events(page, n0)
  const ed = await page.evaluate(() => !!document.querySelector('.ssg-cell-editor'))
  check('1 確定: 書かずエディタが開いたまま', ev.filter((e) => e.type === 'rowsChange').length === 0 && ed, { ev, ed, notice: await notice(page) })
  await page.screenshot({ path: '/tmp/dogfood-rh/RH5/shots/cellmode-1.png', clip: { x: 0, y: 100, width: 1400, height: 300 } })
  await page.keyboard.press('Escape'); await page.waitForTimeout(200)
  // 2. Delete で所見を消す(不良の行)→ 書かない + 案内
  b = await cellBox(page, 3, 'note'); await page.mouse.click(b.x, b.y); await page.waitForTimeout(150)
  n0 = await page.evaluate(() => window.__evCount())
  await page.keyboard.press('Delete'); await page.waitForTimeout(300)
  ev = await events(page, n0)
  const n2 = await notice(page)
  check('2 Delete: 書かずに案内', ev.filter((e) => e.type === 'rowsChange').length === 0 && n2.length > 0, { ev, n2 })
  await page.screenshot({ path: '/tmp/dogfood-rh/RH5/shots/cellmode-2.png', clip: { x: 0, y: 100, width: 1400, height: 300 } })
  // 3. 範囲を選んで Delete(行 1〜4 の所見): 不良の行 3 だけ書かない
  b = await cellBox(page, 1, 'note'); await page.mouse.click(b.x, b.y)
  const b4 = await cellBox(page, 4, 'note'); await page.keyboard.down('Shift'); await page.mouse.click(b4.x, b4.y); await page.keyboard.up('Shift')
  await page.waitForTimeout(150)
  n0 = await page.evaluate(() => window.__evCount())
  await page.keyboard.press('Delete'); await page.waitForTimeout(300)
  ev = await events(page, n0)
  const d3 = await page.evaluate(() => window.__diff())
  const n3 = await notice(page)
  check('3 範囲の Delete: 行 3 だけ書かない', !d3.some((d) => d.id === 3) && d3.some((d) => d.id === 2), { d3, n3 })
  // 4. 貼り付け: 名前の列に空を貼る(行 5)→ 書かない
  await page.evaluate(() => navigator.clipboard.writeText(''))
  b = await cellBox(page, 5, 'name'); await page.mouse.click(b.x, b.y); await page.waitForTimeout(150)
  await page.evaluate(() => navigator.clipboard.writeText('\t'))
  n0 = await page.evaluate(() => window.__evCount())
  await page.keyboard.press('Control+V'); await page.waitForTimeout(400)
  ev = await events(page, n0)
  const n4 = await notice(page)
  console.log('  4 paste tab at name:', JSON.stringify(ev.map((e) => e.type)), n4)
  // 5. setCellValues で未来の日付 → skipped invalid
  const r5 = await page.evaluate(() => window.__rh5.grid().setCellValues([{ rowKey: 6, columnKey: 'date', value: '2027-02-01' }, { rowKey: 7, columnKey: 'inspector', value: 'OK' }]))
  check('5 setCellValues: invalid は skipped', r5.skipped?.some((s) => s.reason === 'invalid') && r5.written === 1, r5)
  // 6. Ctrl+D(excelShortcuts なし)は無関係。置換は find で。
  console.log('--- console ---\n' + consoleMsgs.filter((m) => !m.includes('[vite]')).map((m) => m.split('\n')[0]).join('\n'))
  console.log(`=== ${results.filter(Boolean).length}/${results.length}`)
  await browser.close()
})()
