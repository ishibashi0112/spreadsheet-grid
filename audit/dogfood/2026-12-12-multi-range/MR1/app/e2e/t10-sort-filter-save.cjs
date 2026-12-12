const L = require('./lib.cjs')
const rclick = async (page, rowKey, colKey) => { const p = await L.cellCenter(page, rowKey, colKey); await page.mouse.click(p.x, p.y, { button: 'right' }); await page.waitForTimeout(200) }
const choose = async (page, text) => { await page.locator('[role="menu"] [role^="menuitem"]', { hasText: text }).first().click(); await page.waitForTimeout(300) }
const setup = async (page) => { await page.keyboard.press('Escape'); await L.drag(page, ['EX-00001', 'applicant'], ['EX-00002', 'applicant']); await L.drag(page, ['EX-00004', 'amount'], ['EX-00006', 'amount'], ['Control']); await L.click(page, 'EX-00009', 'note', ['Control']) }
const show = async (page, label) => { const s = await L.snapshot(page); console.log(label, s.ranges.map(L.fmtRange).join(' '), '| sel', L.fmtRange(s.selection), '| aria-selected', s.selectedCount, s.selected.slice(0, 6).join(','), '| bar', s.bar.filter((b) => b.startsWith('範囲') || b.includes('セル /')).join(' ')) }
;(async () => {
  const { browser, page, logs } = await L.open()
  // 変更を作る(変更の追跡の印)
  await L.click(page, 'EX-00002', 'applicant'); await page.keyboard.type('山田 次郎'); await page.keyboard.press('Enter')
  await setup(page); await show(page, 'before save')
  await page.evaluate(() => { window.__forceSaveOk = true })
  await page.click('[data-testid="save"]'); await page.waitForTimeout(1200)
  console.log('save msg', await page.textContent('[data-testid="message"]'), '| unsaved', await page.textContent('[data-testid="unsaved"]'))
  await show(page, 'after save')
  // 保存の失敗
  await L.click(page, 'EX-00003', 'applicant', ['Control']); await page.keyboard.type('X'); await page.keyboard.press('Escape')
  await setup(page)
  await page.keyboard.press('Delete')
  await page.evaluate(() => { window.__forceSaveOk = false; window.__forceSaveFail = true })
  await page.click('[data-testid="save"]'); await page.waitForTimeout(1200)
  console.log('save msg', await page.textContent('[data-testid="message"]'), '| unsaved', await page.textContent('[data-testid="unsaved"]'))
  await show(page, 'after failed save')
  await page.evaluate(() => { window.__forceSaveFail = false })
  await page.screenshot({ path: '/tmp/dogfood-mr/MR1/shots/10-unsaved-marks-ranges.png' })
  await page.keyboard.press('Control+z'); await page.waitForTimeout(200)
  // 並べ替え(メニューから)
  await setup(page); await rclick(page, 'EX-00009', 'note'); await choose(page, '降順で並び替え')
  await show(page, 'after sort desc (menu in range)')
  await page.screenshot({ path: '/tmp/dogfood-mr/MR1/shots/10-after-sort.png' })
  // 並べ替えを外す: Shift+見出し 2 回
  await page.evaluate(() => window.__app.grid().applyState({ sort: [] })); await page.waitForTimeout(200)
  console.log('sort state', JSON.stringify(await page.evaluate(() => window.__app.grid().getState().sort)))
  // 絞り込み
  await setup(page); await rclick(page, 'EX-00004', 'amount'); await choose(page, '絞り込む')
  await show(page, 'after filter by value')
  console.log('rows shown', await page.evaluate(() => window.__app.grid().getRowCounts()))
  console.log(logs.join('\n'))
  await browser.close()
})()
