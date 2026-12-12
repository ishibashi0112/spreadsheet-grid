const L = require('./lib.cjs')
const R = '.mantine-Modal-content'
const snapM = (page) => page.evaluate(() => {
  const g = window.__app.modalGrid(); const root = document.querySelector('.mantine-Modal-content .ssg-root')
  return { ranges: g?.getSelectionRanges(), bar: root ? [...root.querySelectorAll('.ssg-bar--bottom .ssg-bar-chip')].map((c) => c.textContent).filter((t) => t.startsWith('範囲') || t.includes('セル /') || t.includes('合計')) : null, aria: root ? root.querySelectorAll('[aria-selected="true"]').length : null, open: !!document.querySelector('.mantine-Modal-content') }
})
;(async () => {
  const { browser, page, logs } = await L.open()
  await page.click('[data-testid="open-modal"]'); await page.waitForSelector(`${R} .ssg-body-cell`); await page.waitForTimeout(500)
  await L.drag(page, ['D1', 'qty'], ['D3', 'qty'], [], R)
  await L.drag(page, ['D5', 'price'], ['D6', 'price'], ['Control'], R)
  console.log('modal ranges', JSON.stringify(await snapM(page)))
  await page.screenshot({ path: '/tmp/dogfood-mr/MR1/shots/14-modal.png' })
  // 右クリック(ダイアログの中に出るか)
  const p = await L.cellCenter(page, 'D5', 'price', R); await page.mouse.click(p.x, p.y, { button: 'right' }); await page.waitForTimeout(250)
  const menuParent = await page.evaluate(() => { const m = document.querySelector('[role="menu"]'); return m ? { inModalInner: !!m.closest('.mantine-Modal-inner'), visible: m.getBoundingClientRect().width > 0, items: [...m.querySelectorAll('[role^="menuitem"]')].map((e) => e.textContent.trim() + (e.disabled ? '(x)' : '')) } : null })
  console.log('menu', JSON.stringify(menuParent))
  await page.screenshot({ path: '/tmp/dogfood-mr/MR1/shots/14-modal-menu.png' })
  await page.locator('[role="menu"] [role^="menuitem"]', { hasText: '内容を消す' }).click(); await page.waitForTimeout(200)
  console.log('detail log', JSON.stringify(await page.evaluate(() => window.__app.detailLog.map((e) => e.diffs.map((d) => `${d.id}.${d.key}:${d.from}->${d.to}`)))))
  await page.keyboard.press('Control+z'); await page.waitForTimeout(200)
  console.log('after undo', JSON.stringify(await snapM(page)))
  // Esc: 範囲が 2 つ → 範囲だけ外れてダイアログは閉じない?
  await page.keyboard.press('Escape'); await page.waitForTimeout(300)
  console.log('after Esc#1', JSON.stringify(await snapM(page)))
  await page.keyboard.press('Escape'); await page.waitForTimeout(300)
  console.log('after Esc#2', JSON.stringify(await snapM(page)))
  await page.keyboard.press('Escape'); await page.waitForTimeout(300)
  console.log('after Esc#3', JSON.stringify(await snapM(page)))
  // 1 つの範囲の後の Esc
  if (!(await snapM(page)).open) { await page.click('[data-testid="open-modal"]'); await page.waitForSelector(`${R} .ssg-body-cell`); await page.waitForTimeout(400) }
  await L.drag(page, ['D1', 'qty'], ['D3', 'qty'], [], R)
  await page.keyboard.press('Escape'); await page.waitForTimeout(300)
  console.log('single range Esc#1', JSON.stringify(await snapM(page)))
  // コピー → 案内の位置(ダイアログの中に出るか)
  if (!(await snapM(page)).open) { await page.click('[data-testid="open-modal"]'); await page.waitForSelector(`${R} .ssg-body-cell`); await page.waitForTimeout(400) }
  await L.click(page, 'D2', 'item', [], R); await L.click(page, 'D5', 'price', ['Control'], R)
  await page.keyboard.press('Control+c'); await page.waitForTimeout(200)
  const notice = await page.evaluate(() => { const n = document.querySelector('.ssg-grid-notice'); if (!n) return null; const r = n.getBoundingClientRect(); const top = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); return { text: n.textContent, inModal: !!n.closest('.mantine-Modal-content'), onTop: n.contains(top), rect: [r.left, r.top, r.width, r.height].map(Math.round) } })
  console.log('notice', JSON.stringify(notice))
  await page.screenshot({ path: '/tmp/dogfood-mr/MR1/shots/14-modal-notice.png' })
  console.log(logs.join('\n'))
  await browser.close()
})()
