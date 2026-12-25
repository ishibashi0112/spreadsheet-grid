import { open, w, done, cell } from './lib.mjs'
import fs from 'node:fs'
const p = await open('basic&strict=0'); await w(p, 900); await cell(p, 'a2', 'date').dblclick(); await w(p, 600)
await p.addScriptTag({ content: fs.readFileSync('node_modules/axe-core/axe.min.js', 'utf8') })
console.log(await p.evaluate(async () => (await window.axe.run(document, { runOnly: ['label-content-name-mismatch', 'color-contrast'] })).violations.map((v) => v.id + ': ' + v.nodes.slice(0, 5).map((n) => n.html.replace(/class="[^"]*"/, '').slice(0, 130)).join('\n   '))))
console.log(await p.evaluate(() => { const b = document.querySelector('.ssg-dp-nav-title'); return b.closest('.ssg-select-editor-popover')?.outerHTML.slice(0, 700) }))
await p.context().close()
const q = await open('basic&strict=0'); await w(q, 900); await q.evaluate(() => { window.__set.a(window.__mk(500, 'a')); window.__set.aP({ pagination: true }) }); await w(q, 600); await q.evaluate(() => window.__h.a.selectCell(170, 2)); await w(q, 1500); console.log('page', await q.evaluate(() => [window.__h.a.getPageInfo(), window.__h.a.getActiveCell(), document.querySelector('.ssg-body-row .ssg-body-cell')?.textContent, (() => { const e = document.querySelector('[data-row-key="a170"]')?.getBoundingClientRect(); return e && [e.top, e.bottom] })()])); await done()