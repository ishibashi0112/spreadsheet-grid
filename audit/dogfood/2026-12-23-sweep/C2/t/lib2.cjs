const fs = require('fs'); const { open } = require('./lib.cjs')
exports.boot = async (query, o) => {
  const h = await open(query, o)
  await h.page.waitForSelector('.ssg-body-row[data-row-key]', { timeout: 30000 }); await h.wait(600)
  const inject = async () => { await h.page.addScriptTag({ content: fs.readFileSync(__dirname + '/pg.js', 'utf8') }) }
  await inject(); if (!/view=big/.test(query)) await h.ev(() => P.setBase()); h.inject = inject
  h.rect = (rk, ck) => h.ev(([a, b]) => P.cellRect(a, b), [rk, ck])
  h.at = async (rk, ck, dx) => { for (let i = 0; i < 4; i++) { const r = await h.rect(rk, ck); if (r) { const p = { x: r.x + (dx ?? Math.min(r.w / 2, 30)), y: r.y + r.h / 2 }; if (await h.ev(([x, y, a, b]) => { const e = document.elementFromPoint(x, y)?.closest('[data-ssg-col-key]'); return e?.getAttribute('data-ssg-col-key') === b && e.closest('[data-row-key]')?.getAttribute('data-row-key') === a }, [p.x, p.y, rk, ck])) return p } await h.show(rk, ck) } throw new Error(`押せない ${rk} ${ck}`) }
  h.click = async (rk, ck, opt = {}) => { const p = await h.at(rk, ck, opt.dx); await h.page.mouse.click(p.x, p.y, opt) }
  h.dbl = async (rk, ck) => { const p = await h.at(rk, ck); await h.page.mouse.dblclick(p.x, p.y) }
  h.drag = async (a, b) => { const q0 = await h.at(...b), p = await h.at(...a), q = await h.rect(...b); await h.page.mouse.move(p.x, p.y); await h.page.mouse.down(); await h.page.mouse.move(q.x + 20, q.y + q.h / 2, { steps: 6 }); await h.page.mouse.up() }
  h.show = (rk, ck) => h.ev(([a, b]) => { const g = t.grid; g.revealRow(a, { columnKey: b }) }, [rk, ck]).then(() => h.wait(150))
  h.row = (id) => h.ev((i) => P.row(i), id)
  h.check = async (label) => { await h.wait(120); const r = await h.ev(() => P.all()); const bad = r.dom.length + r.changes.length + r.data.length; console.log(bad ? `NG ${label} ${JSON.stringify(r)}` : `ok ${label}`); return !bad }
  h.is = (label, got, exp) => { const g = JSON.stringify(got), e = JSON.stringify(exp); console.log(g === e ? `ok ${label}` : `NG ${label}: 実際 ${g} 期待 ${e}`) }
  h.tool = (name, input) => h.ev(async ([n, i]) => { const r = await t.tools.execute('eq_' + n, i); t.flush(); return r }, [name, input])
  h.diag = () => { const m = new Map(); for (const [s, ty, tx] of h.cons) { if (/\[vite\]/.test(tx)) continue; const k = `${s} | ${ty} | ${tx.split('\n').slice(0, 2).join(' ')}`; m.set(k, (m.get(k) ?? 0) + 1) } for (const [k, v] of m) console.log(`  [${v}] ${k.slice(0, 420)}`) }
  return h
}
