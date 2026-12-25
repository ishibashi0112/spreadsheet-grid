import { open, w, done, cell } from './lib.mjs'
for (const a of []) { const p = await open('basic&strict=0'); await w(p, 800); await p.evaluate((a) => { a === 'obj' ? window.__h.a.selectCell({ row: 3, col: 3 }) : window.__h.a.selectCell(3, 3); window.__h.a.scrollToRow(20); window.__h.a.scrollToBottom();  window.__h.a.openFind(); window.__h.a.closeFind() }, a); await w(p, 500); console.log('selectCell', a, p.errs); await p.context().close() }
for (const pc of ['', 'fn', 'el']) {
  const p = await open('fs&strict=0&pc=' + pc); p.setDefaultTimeout(8000); await w(p, 1000)
  const vis = (sel) => p.evaluate((sel) => { const e = document.querySelector(sel); if (!e) return 'なし'; const r = e.getBoundingClientRect(); const t = document.elementFromPoint(r.x + r.width / 2, r.y + Math.min(12, r.height / 2)); return (e.contains(t) || t === e ? '見える' : '隠れて押せない') + ' 親=' + (e.parentElement.id || e.parentElement.tagName) }, sel)
  for (const fs of [0, 1]) {
    if (fs) { await p.evaluate(() => document.getElementById('fs').requestFullscreen()); await w(p, 700) }
    await cell(p, 'a2', 'name').click({ button: 'right' }); await w(p, 400); console.log('pc=' + pc, 'fs' + fs, '右クリック', await vis('.ssg-menu-panel')); await p.keyboard.press('Escape'); await w(p, 300)
  }
  await p.context().close()
}
await done()