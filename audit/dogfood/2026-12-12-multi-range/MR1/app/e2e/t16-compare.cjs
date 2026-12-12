const L = require('./lib.cjs')
const base = process.argv[2]
const lines = []
const out = (...a) => lines.push(a.map((x) => (typeof x === 'string' ? x : JSON.stringify(x))).join(' '))
const snap = async (page, label) => {
  const s = await page.evaluate(() => {
    const g = window.__app.grid()
    const root = document.querySelector('.ssg-root')
    return {
      sel: g.getSelection(), active: g.getActiveCell(),
      ranges: typeof g.getSelectionRanges === 'function' ? g.getSelectionRanges() : '(no method)',
      aria: [...root.querySelectorAll('[aria-selected="true"]')].map((c) => `${c.closest('[data-row-key]')?.getAttribute('data-row-key')}:${c.getAttribute('data-ssg-col-key')}`).join(','),
      bar: [...root.querySelectorAll('.ssg-bar--bottom .ssg-bar-chip')].map((c) => c.textContent).join(' | '),
      overlays: [...root.querySelectorAll('[class*="ssg-selection-overlay"]')].map((o) => o.className).join(','),
      focus: document.activeElement?.className?.slice?.(0, 40),
      state: JSON.stringify(g.getState().selection ?? null),
    }
  })
  out(label, s)
}
;(async () => {
  const { browser, page, logs } = await L.open({ url: base })
  const logLen = () => page.evaluate(() => window.__app.log.length)
  await L.click(page, 'EX-00001', 'applicant'); await snap(page, 'click B1')
  await L.click(page, 'EX-00005', 'amount', ['Control']); await snap(page, 'ctrl+click F5')
  await L.drag(page, ['EX-00008', 'dept'], ['EX-00010', 'account'], ['Control']); await snap(page, 'ctrl+drag C8:E10')
  await L.clickAt(page, await L.rowHeader(page, 'EX-00003'), ['Control']); await snap(page, 'ctrl+rowheader 3')
  await L.clickAt(page, await L.colHeader(page, 'date'), ['Control']); await snap(page, 'ctrl+colheader date')
  await L.clickAt(page, await L.colHeader(page, 'date'), ['Meta']); await snap(page, 'meta+colheader date')
  await L.click(page, 'EX-00002', 'applicant', ['Meta']); await snap(page, 'meta+click B2')
  await L.drag(page, ['EX-00002', 'applicant'], ['EX-00003', 'dept']); await L.click(page, 'EX-00006', 'dept', ['Control', 'Shift']); await snap(page, 'ctrl+shift+click C6')
  // Delete と元に戻す / やり直す
  await L.drag(page, ['EX-00012', 'applicant'], ['EX-00013', 'dept'])
  await L.click(page, 'EX-00014', 'applicant', ['Control'])
  const n0 = await logLen()
  await page.keyboard.press('Delete'); await page.waitForTimeout(200)
  out('delete after ctrl-click', await page.evaluate((n) => window.__app.log.slice(n).map((e) => e.diffs.map((d) => `${d.id}.${d.key}`)), n0))
  await L.click(page, 'EX-00016', 'date'); await page.keyboard.press('Control+z'); await page.waitForTimeout(200); await snap(page, 'undo')
  await page.keyboard.press('Control+y'); await page.waitForTimeout(200); await snap(page, 'redo')
  // コピー
  await page.evaluate(() => navigator.clipboard.writeText('(前)'))
  await L.drag(page, ['EX-00001', 'applicant'], ['EX-00002', 'dept']); await L.click(page, 'EX-00005', 'amount', ['Control'])
  await page.keyboard.press('Control+c'); await page.waitForTimeout(200)
  out('copy', JSON.stringify(await page.evaluate(() => navigator.clipboard.readText())), await page.evaluate(() => [...document.querySelectorAll('.ssg-grid-notice')].map((e) => e.textContent)))
  // 1 セル貼り付け(範囲へ)
  await page.evaluate(() => navigator.clipboard.writeText('P'))
  await L.drag(page, ['EX-00001', 'note'], ['EX-00002', 'note']); await L.click(page, 'EX-00004', 'note', ['Control'])
  const n1 = await logLen(); await page.keyboard.press('Control+v'); await page.waitForTimeout(250)
  out('paste', await page.evaluate((n) => window.__app.log.slice(n).map((e) => e.diffs.map((d) => `${d.id}.${d.key}=${d.to}`)), n1))
  // 右クリックの中身
  await L.drag(page, ['EX-00001', 'applicant'], ['EX-00003', 'applicant'])
  const p = await L.cellCenter(page, 'EX-00002', 'applicant'); await page.keyboard.down('Control'); await page.mouse.click(p.x, p.y, { button: 'right' }); await page.keyboard.up('Control'); await page.waitForTimeout(200)
  out('ctrl+rightclick menu', await page.evaluate(() => [...document.querySelectorAll('[role="menu"] [role^="menuitem"]')].map((e) => e.textContent.trim() + (e.disabled ? '(x)' : ''))))
  await snap(page, 'after ctrl+rightclick')
  await page.keyboard.press('Escape')
  // Esc
  await page.keyboard.press('Escape'); await snap(page, 'esc')
  out('logs', logs)
  console.log(lines.join('\n'))
  await browser.close()
})()
