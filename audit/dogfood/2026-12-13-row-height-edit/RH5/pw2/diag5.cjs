const { open, cellBox } = require('../pw/lib.cjs')
const scen = {
  'Ctrl+End then F2': async (p) => { const b = await cellBox(p, 2, 'name'); await p.mouse.click(b.x, b.y); await p.keyboard.press('Control+End'); await p.waitForTimeout(400); await p.keyboard.press('F2') },
  'edit bottom visible row': async (p) => {
    const lastKey = await p.evaluate(() => { const sc = document.querySelector('.ssg-scroll-container').getBoundingClientRect(); const rs = [...document.querySelectorAll('.ssg-body-row[data-pane="center"]')].filter((e) => e.getBoundingClientRect().bottom <= sc.bottom - 2); rs.sort((a, b) => b.getBoundingClientRect().top - a.getBoundingClientRect().top); return +rs[0].getAttribute('data-row-key') })
    const b = await cellBox(p, lastKey, 'inspector'); await p.mouse.dblclick(b.x, b.y) },
  'error then Enter row 3 note': async (p) => { let b = await cellBox(p, 3, 'name'); await p.mouse.dblclick(b.x, b.y); await p.waitForTimeout(150); b = await cellBox(p, 3, 'note'); await p.mouse.click(b.x, b.y); await p.waitForTimeout(150); await p.keyboard.press('Control+A'); await p.keyboard.press('Delete'); await p.keyboard.press('Enter') },
  'wheel while editing': async (p) => { const b = await cellBox(p, 2, 'name'); await p.mouse.dblclick(b.x, b.y); await p.mouse.move(700, 500); for (let i = 0; i < 6; i++) { await p.mouse.wheel(0, 120); await p.waitForTimeout(50) } },
  'narrow tab through': async (p) => { await p.setViewportSize({ width: 640, height: 800 }); await p.waitForTimeout(200); const b = await cellBox(p, 3, 'name'); await p.mouse.dblclick(b.x, b.y); for (let i = 0; i < 9; i++) { await p.keyboard.press('Tab'); await p.waitForTimeout(100) } },
  'click error message': async (p) => { let b = await cellBox(p, 3, 'note'); await p.mouse.dblclick(b.x, b.y); await p.keyboard.press('Control+A'); await p.keyboard.press('Delete'); await p.keyboard.press('Shift+Tab'); await p.keyboard.press('Enter'); await p.waitForTimeout(200); await p.click('.ssg-row-edit-strip-messages button') },
}
;(async () => {
  for (const [name, fn] of Object.entries(scen)) {
    const { browser, page, consoleMsgs } = await open(process.argv[2] ?? 'http://localhost:5805/?rows=signal&fail=0&count=3000')
    const n0 = consoleMsgs.length
    try { await fn(page) } catch (e) { console.log('ERR', e.message.slice(0, 80)) }
    await page.waitForTimeout(500)
    const d = {}
    for (const m of consoleMsgs.slice(n0)) { const mm = m.match(/effect "([^"]+)"/); if (mm) d[mm[1]] = (d[mm[1]] ?? 0) + 1; else if (!/vite/.test(m)) d['other:' + m.slice(0, 120)] = 1 }
    console.log(name.padEnd(30), JSON.stringify(d))
    await browser.close()
  }
})()
