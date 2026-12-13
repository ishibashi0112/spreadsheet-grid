// 場面ごとに新しいページで、出る診断を調べる(Solid は同じ効果の診断を 1 回しか出さないため)
const { open, cellBox, installHelpers } = require('../pw/lib.cjs')
const start = async (page, key, col, text) => { const b = await cellBox(page, key, col); await page.mouse.dblclick(b.x, b.y); await page.waitForTimeout(100); if (text) { await page.keyboard.press('Control+A'); await page.keyboard.type(text) } await page.keyboard.press('Tab'); await page.waitForTimeout(100) }
const scenarios = {
  'save Enter': async (p) => { await start(p, 1, 'name', 'A'); await p.keyboard.press('Enter') },
  'save click other row': async (p) => { await start(p, 1, 'name', 'A'); const b = await cellBox(p, 6, 'name'); await p.mouse.click(b.x, b.y) },
  'save outside': async (p) => { await start(p, 1, 'name', 'A'); await p.click('[data-testid="outside-input"]') },
  'cancel Esc': async (p) => { await start(p, 1, 'name', 'A'); await p.keyboard.press('Escape') },
  'validation error + fix': async (p) => { await start(p, 3, 'note', ''); await p.keyboard.press('Shift+Tab'); await p.keyboard.press('Control+A'); await p.keyboard.press('Delete'); await p.keyboard.press('Enter'); await p.waitForTimeout(200); await p.keyboard.type('ok'); await p.keyboard.press('Enter') },
  'filter out valid': async (p) => { await start(p, 10, 'inspector', 'F'); await p.evaluate(() => window.__rh5.grid().applyState({ filters: { columnFilters: { result: { kind: 'set', values: ['不良'] } } } })) },
  'filter out invalid': async (p) => { await start(p, 3, 'note', ''); await p.keyboard.press('Shift+Tab'); await p.keyboard.press('Control+A'); await p.keyboard.press('Delete'); await p.keyboard.press('Tab'); await p.evaluate(() => window.__rh5.grid().applyState({ filters: { columnFilters: { result: { kind: 'set', values: ['良'] } } } })) },
  'external remove editing row': async (p) => { await start(p, 5, 'inspector', 'R'); await p.evaluate(() => window.__rh5.externalRemove(5)) },
  'external update editing row + save': async (p) => { await start(p, 5, 'inspector', 'R'); await p.evaluate(() => window.__rh5.externalUpdate(5, { location: '屋上' })); await p.waitForTimeout(200); await p.keyboard.press('Enter') },
  'paste tsv in editor': async (p) => { const b = await cellBox(p, 13, 'name'); await p.mouse.dblclick(b.x, b.y); await p.evaluate(() => navigator.clipboard.writeText('空調機 1号機\t倉庫B\t2026-12-01')); await p.keyboard.press('Control+A'); await p.keyboard.press('Control+V'); await p.waitForTimeout(150); await p.keyboard.press('Enter') },
  'save row that changes height': async (p) => { await start(p, 1, 'note', ''); await p.keyboard.type('とても長い所見。'.repeat(10)); await p.keyboard.press('Enter') },
  'row undo/redo': async (p) => { await start(p, 1, 'name', 'A'); await p.keyboard.press('Enter'); await p.waitForTimeout(200); await p.keyboard.press('Control+Z'); await p.waitForTimeout(200); await p.keyboard.press('Control+Y') },
  'stopRowEdit via send': async (p) => { await start(p, 1, 'name', 'A'); await p.click('[data-testid="send"]'); await p.waitForTimeout(1200) },
  'sort while editing': async (p) => { await start(p, 9, 'inspector', 'S'); await p.evaluate(() => window.__rh5.grid().applyState({ sort: [{ columnKey: 'value', direction: 'desc' }] })) },
  'editMode -> cell while editing': async (p) => { await start(p, 9, 'inspector', 'S'); await p.click('[data-testid="toggle-edit"]') },
  'Show off while editing': async (p) => { await start(p, 9, 'inspector', 'S'); await p.click('[data-testid="toggle-visible"]'); await p.click('[data-testid="toggle-visible"]') },
}
;(async () => {
  const url = process.argv[2] ?? 'http://localhost:5805/?rows=signal&fail=0&count=3000'
  for (const [name, fn] of Object.entries(scenarios)) {
    const { browser, page, consoleMsgs } = await open(url)
    await installHelpers(page)
    const n0 = consoleMsgs.length
    try { await fn(page) } catch (e) { console.log(name, 'ERR', e.message.slice(0, 100)) }
    await page.waitForTimeout(500)
    const d = {}
    for (const m of consoleMsgs.slice(n0)) { const mm = m.match(/\[([A-Z_]+)\] effect "([^"]+)"[^:]*: it wrote "([^"]+)"/); if (mm) d[mm[2]] = (d[mm[2]] ?? 0) + 1; else if (!/vite/.test(m)) d['other:' + m.slice(0, 120)] = 1 }
    console.log(name.padEnd(36), JSON.stringify(d))
    await browser.close()
  }
})()
