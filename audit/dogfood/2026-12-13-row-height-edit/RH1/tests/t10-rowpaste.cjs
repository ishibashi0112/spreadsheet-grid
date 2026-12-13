// 行の編集: エディタの中でタブ区切りの 1 行を貼る / 編集中の行への貼り付け・Delete / 編集中の Ctrl+Z
const L = require('./lib.cjs')
;(async () => {
  const { browser, page, consoleMsgs } = await L.open()
  const notice = () => page.evaluate(() => [...document.querySelectorAll('.ssg-grid-notice')].map((e) => e.textContent))
  const rowCells = (ri) => page.evaluate((ri) => Object.fromEntries([...document.querySelectorAll(`.ssg-body-row[data-row-index="${ri}"] [data-ssg-col-key]`)].map((c) => [c.getAttribute('data-ssg-col-key'), c.textContent])), ri)
  // 1. 顧客のエディタで TSV を貼る(顧客 / 担当 / 受注日 / 納期 / 数量)
  let n0 = await L.logLen(page)
  await page.evaluate(() => navigator.clipboard.writeText('大和商事株式会社\t鈴木 美咲\t2026/11/01\t2026/11/20\t12'))
  await L.dblclickCell(page, 0, 'customer')
  await page.keyboard.press('Control+A')
  await page.keyboard.press('Control+v'); await page.waitForTimeout(300)
  console.log('1 after paste: editor', JSON.stringify(await L.editorValue(page)), 'cells', JSON.stringify(await rowCells(0)))
  console.log('   rows', JSON.stringify(await L.rowById(page, 1)), 'log', JSON.stringify(await L.getLog(page, n0)))
  await page.screenshot({ path: '../shots/t10-tsv-paste.png' })
  // 編集中の Ctrl+Z(欄の中)
  await page.keyboard.press('Control+z'); await page.waitForTimeout(200)
  console.log('1b ctrl+z in editor: editor', JSON.stringify(await L.editorValue(page)), 'cells', JSON.stringify(await rowCells(0)), 'editing', await page.evaluate(() => !!document.querySelector('.ssg-body-row--row-editing')))
  await page.keyboard.press('Enter'); await page.waitForTimeout(300)
  console.log('1c Enter: log', JSON.stringify(await L.getLog(page, n0)))
  console.log('   rows', JSON.stringify(await L.rowById(page, 1)))
  // 2. 編集中(エディタを閉じた状態)で同じ行の範囲へ貼る・Delete
  n0 = await L.logLen(page)
  await L.dblclickCell(page, 1, 'customer')
  await page.keyboard.press('Tab') // rep editor
  await page.keyboard.press('Escape') // ← これは行の取消になるはず
  await page.waitForTimeout(200)
  console.log('2 Esc in rep editor: editing', await page.evaluate(() => !!document.querySelector('.ssg-body-row--row-editing')), 'log', JSON.stringify(await L.getLog(page, n0)))
  // チェックボックスの欄(エディタの無い欄)にいる間に Ctrl+V / Delete
  n0 = await L.logLen(page)
  await L.dblclickCell(page, 1, 'status'); await page.keyboard.press('Tab'); await page.waitForTimeout(150) // confirmed 欄
  await page.evaluate(() => navigator.clipboard.writeText('メモ貼り付け'))
  // 備考へ移る: Tab
  await page.keyboard.press('Tab'); await page.waitForTimeout(100) // note editor opens
  await page.keyboard.press('Escape') // cancel row?
  await page.waitForTimeout(200)
  console.log('2b', JSON.stringify(await L.getLog(page, n0)))
  // 3. 編集中の行で、マウスで範囲を選んで Delete(customer..rep of the same row)
  n0 = await L.logLen(page)
  await L.dblclickCell(page, 2, 'customer'); await page.waitForTimeout(150)
  const a = await L.cellBox(page, 2, 'orderDate'); const b = await L.cellBox(page, 2, 'dueDate')
  await page.mouse.move(a.x + 10, a.y + 10); await page.mouse.down(); await page.mouse.move(b.x + 20, b.y + 10, { steps: 4 }); await page.mouse.up(); await page.waitForTimeout(150)
  console.log('3 after drag select: editing', await page.evaluate(() => document.querySelector('.ssg-body-row--row-editing')?.getAttribute('data-row-index')), 'editor', JSON.stringify(await L.editorValue(page)), 'sel', await page.evaluate(() => document.querySelector('.ssg-selection-overlay') ? 'overlay' : 'none'))
  await page.keyboard.press('Delete'); await page.waitForTimeout(250)
  console.log('3 Delete: cells', JSON.stringify(await rowCells(2)), 'rows', JSON.stringify(await L.rowById(page, 3)), 'log', JSON.stringify(await L.getLog(page, n0)), 'notice', JSON.stringify(await notice()))
  // Ctrl+V into the editing row range
  await page.evaluate(() => navigator.clipboard.writeText('2026-12-01\t2026-12-24'))
  await page.keyboard.press('Control+v'); await page.waitForTimeout(250)
  console.log('3 paste: cells', JSON.stringify(await rowCells(2)), 'rows', JSON.stringify(await L.rowById(page, 3)), 'log', JSON.stringify(await L.getLog(page, n0)))
  // 編集中の Ctrl+Z(エディタの外)→ 行の編集の取消
  await page.keyboard.press('Control+z'); await page.waitForTimeout(250)
  console.log('3 ctrl+z: editing', await page.evaluate(() => !!document.querySelector('.ssg-body-row--row-editing')), 'cells', JSON.stringify(await rowCells(2)), 'log', JSON.stringify(await L.getLog(page, n0)))
  // 4. 編集中に別の行の範囲を選んで Delete → ?
  n0 = await L.logLen(page)
  await L.dblclickCell(page, 4, 'customer'); await page.keyboard.press('Control+A'); await page.keyboard.type('東和化成(株)')
  await page.keyboard.press('Tab')
  await page.keyboard.press('Escape') // (select の search) で行の取消?
  await page.waitForTimeout(200)
  console.log('4', JSON.stringify(await L.getLog(page, n0)))
  console.log('console', JSON.stringify(consoleMsgs.filter((m) => !/vite|DevTools/.test(m.text))))
  await browser.close()
})()
