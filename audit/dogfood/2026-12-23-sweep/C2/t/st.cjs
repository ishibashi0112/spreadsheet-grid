const { boot } = require('./lib2.cjs')
;(async () => { const h = await boot('view=signal', { prod: true }); const { page } = h
 await h.click('E0004', 'site'); await h.key('Control+h'); await h.wait(200); await h.key('Escape'); await h.wait(200); await h.ev(() => { t.grid.scrollToCell(0, t.grid.getColIndex('status')) }); await h.wait(400)
 console.log(await h.ev(() => [P.cellRect('E0001', 'status'), t.grid.getColIndex('status'), (() => { const r = P.cellRect('E0001', 'status'); const e = r && document.elementFromPoint(r.x + 30, r.y + r.h / 2); return e?.outerHTML.slice(0, 200) })()])); await page.screenshot({ path: '/tmp/sweep/apps/C2/s-st.png' }); await h.close() })()
