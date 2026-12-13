// 新しい props を書かない表で、同じ操作を tarball(5805?plain)と公開版 1.19.0(5815)で行い比べる
const { open, rowRects, checkRows, activeInfo, cellText, cellBox } = require('../pw/lib.cjs')
const url = process.argv[2]
const tag = process.argv[3]
;(async () => {
  const { browser, page, consoleMsgs } = await open(url)
  const out = []
  const log = (k, v) => out.push(`${k} ${JSON.stringify(v)}`)
  const ev = () => page.evaluate(() => window.__rh5.events.length)
  const snapRows = async () => (await rowRects(page)).filter((r) => r.pane === 'center').slice(0, 6).map((r) => `${r.key}:${r.top}+${r.h}`)
  const dom = () => page.evaluate(() => { const r = document.querySelector('.ssg-body-row[data-pane="center"][data-row-key="2"]'); return r ? r.outerHTML.replace(/style="[^"]*"/g, '').slice(0, 1500) : null })
  log('rows', await snapRows())
  log('dom', await dom())
  // セルの編集
  let b = await cellBox(page, 1, 'name')
  await page.mouse.dblclick(b.x, b.y); await page.waitForTimeout(150)
  await page.keyboard.press('Control+A'); await page.keyboard.type('テスト 1号機'); await page.keyboard.press('Enter'); await page.waitForTimeout(250)
  log('edit name', { ev: await ev(), cell: await cellText(page, 1, 'name'), active: await activeInfo(page) })
  await page.keyboard.press('Control+Z'); await page.waitForTimeout(250)
  log('undo', { ev: await ev(), cell: await cellText(page, 1, 'name') })
  await page.keyboard.press('Control+Y'); await page.waitForTimeout(250)
  log('redo', { ev: await ev(), cell: await cellText(page, 1, 'name') })
  // F2 → Tab → Esc
  b = await cellBox(page, 4, 'inspector'); await page.mouse.click(b.x, b.y); await page.keyboard.press('F2'); await page.waitForTimeout(150)
  await page.keyboard.type('X'); await page.keyboard.press('Tab'); await page.waitForTimeout(200)
  log('F2 tab', { ev: await ev(), cell: await cellText(page, 4, 'inspector'), active: await activeInfo(page) })
  await page.keyboard.press('F2'); await page.keyboard.type('Y'); await page.keyboard.press('Escape'); await page.waitForTimeout(200)
  log('esc', { ev: await ev(), cell: await cellText(page, 4, 'note'), active: await activeInfo(page) })
  // 打ち始め・空にして確定(validate mark)
  b = await cellBox(page, 5, 'name'); await page.mouse.click(b.x, b.y); await page.keyboard.press('Delete'); await page.waitForTimeout(250)
  log('delete name', { ev: await ev(), cell: await cellText(page, 5, 'name'), invalid: await page.evaluate(() => [...document.querySelectorAll('.ssg-body-cell--invalid, [aria-invalid="true"]')].length) })
  // 範囲の Delete と貼り付け
  b = await cellBox(page, 6, 'inspector'); await page.mouse.click(b.x, b.y)
  const b2 = await cellBox(page, 8, 'note'); await page.keyboard.down('Shift'); await page.mouse.click(b2.x, b2.y); await page.keyboard.up('Shift')
  await page.keyboard.press('Control+C'); await page.waitForTimeout(150)
  const clip = await page.evaluate(() => navigator.clipboard.readText())
  log('copy', clip)
  b = await cellBox(page, 10, 'inspector'); await page.mouse.click(b.x, b.y); await page.keyboard.press('Control+V'); await page.waitForTimeout(300)
  log('paste', { ev: await ev(), cells: [await cellText(page, 10, 'inspector'), await cellText(page, 12, 'note')] })
  // 並べ替え・スクロール
  await page.evaluate(() => window.__rh5.grid().applyState({ sort: [{ columnKey: 'value', direction: 'desc' }] })); await page.waitForTimeout(400)
  log('sorted', await snapRows())
  await page.evaluate(() => window.__rh5.grid().applyState({ sort: [] })); await page.waitForTimeout(300)
  b = await cellBox(page, 2, 'name'); await page.mouse.click(b.x, b.y)
  await page.keyboard.press('Control+End'); await page.waitForTimeout(400)
  log('ctrl+end', { rows: await snapRows(), st: await page.evaluate(() => document.querySelector('.ssg-scroll-container').scrollTop) })
  await page.keyboard.press('Control+Home'); await page.waitForTimeout(400)
  await page.mouse.move(700, 500)
  for (let i = 0; i < 10; i++) { await page.mouse.wheel(0, 200); await page.waitForTimeout(40) }
  await page.waitForTimeout(300)
  const rr = await rowRects(page)
  log('wheel', { probs: checkRows(rr), st: await page.evaluate(() => document.querySelector('.ssg-scroll-container').scrollTop) })
  await page.evaluate(() => window.__rh5.grid().scrollToRow(12345, { align: 'center' })); await page.waitForTimeout(400)
  log('scrollToRow', { probs: checkRows(await rowRects(page)), st: await page.evaluate(() => document.querySelector('.ssg-scroll-container').scrollTop) })
  // Show
  await page.click('[data-testid="toggle-visible"]'); await page.waitForTimeout(200)
  await page.click('[data-testid="toggle-visible"]'); await page.waitForSelector('.ssg-body-row[data-row-index]'); await page.waitForTimeout(300)
  log('reshown', await snapRows())
  const diag = {}
  for (const m of consoleMsgs) { const mm = m.match(/\[([A-Z_]+)\] effect "([^"]+)"/); if (mm) diag[mm[1] + ':' + mm[2]] = (diag[mm[1] + ':' + mm[2]] ?? 0) + 1 }
  log('diagnostics', diag)
  log('other console', consoleMsgs.filter((m) => !/EFFECT_|\[vite\]/.test(m)).map((m) => m.slice(0, 200)))
  require('fs').writeFileSync(`/tmp/dogfood-rh/RH5/out/plain-${tag}.txt`, out.join('\n'))
  await browser.close()
})()
