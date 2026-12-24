const { chromium } = require('playwright'); const fs = require('fs'); const path = require('path')
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
function rng(seed) { let a = seed * 7919 + 13; return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296 } }
const TEXTS = ['abc', '12', '-5', '3.5', '2026-05-06', '5/6', '930', '東京', 'あ', '1', '>10', '営業', 'A', '優', '10..200', '2026-05-06 10:30', '急ぎ、新規', 'x'.repeat(14)]
const PASTES = ['12', 'abc', '1\t2\n3\t4', '東京\t大阪\n営業\t開発\nA\tB', '2026-01-02\t10:30\n2026/3/4\t930', '田中1\n佐藤2\n青木3', '', '"a\nb"\tc', '¥1,234\t１２３', '急ぎ、継続\t5', '優\t可\t田中1']
async function open(url, name) {
  const browser = await chromium.launch(); const ctx = await browser.newContext({ viewport: { width: 1500, height: 900 }, deviceScaleFactor: 1, locale: 'ja-JP' })
  await ctx.grantPermissions(['clipboard-read', 'clipboard-write'], { origin: new URL(url).origin }); await ctx.addInitScript({ path: path.join(__dirname, 'inpage.js') })
  const page = await ctx.newPage(); const con = []; page.on('console', (m) => { if (!/DevTools|Download the/.test(m.text())) con.push(`[${m.type()}] ${m.text().slice(0, 600)}`) }); page.on('pageerror', (e) => con.push(`[pageerror] ${e.message}`)); page.on('dialog', (d) => d.dismiss().catch(() => {}))
  await page.goto(url); await page.waitForSelector('.ssg-body-row', { timeout: 60000 }); await sleep(900); return { browser, page, con, name, url }
}
const N = (s) => String(s).replace(/127\.0\.0\.1:56\d\d/g, 'HOST').replace(/\d{1,2}:\d{2}:\d{2}/g, 'TT').replace(/N[a-z0-9]{8}-(\d+)/g, 'N-$1').replace(/index-[\w-]{8}\.js[:\d]*/g, 'JS').replace(/\d+(\.\d+)? ?ms/g, 'MS')
const grab = (p) => p.evaluate(() => ({ dom: __snap(), st: __state(), log: __u1.log.length })).catch((e) => ({ dom: ['EVALERR ' + e.message], st: {}, log: 0 }))
async function settled(p, max = 2500) { let prev = '', g, t0 = Date.now(); for (;;) { await sleep(70); g = await grab(p.page); const h = g.dom.join('\n') + JSON.stringify(g.st) + g.log; if (h === prev) return g; prev = h; if (Date.now() - t0 > max) return g } }
async function rest(p, from) { return p.page.evaluate((f) => ({ log: __u1.log.slice(f).map((x) => JSON.stringify(x)), pr: __u1.prints, dl: __u1.downloads }), from) }
function dl(a, b) { const out = []; const A = a.map(N), B = b.map(N); let i = 0; while (i < A.length && i < B.length && A[i] === B[i]) i++; if (i === A.length && i === B.length) return null; let ea = A.length, eb = B.length; while (ea > i && eb > i && A[ea - 1] === B[eb - 1]) { ea--; eb-- } out.push(`@${i} (A ${ea - i} 行 / B ${eb - i} 行)`); for (const l of A.slice(i, Math.min(ea, i + 6))) out.push('A ' + l.slice(0, 700)); for (const l of B.slice(i, Math.min(eb, i + 6))) out.push('B ' + l.slice(0, 700)); return out.join('\n') }
async function compare(A, B, marks, opts) {
  const [ga, gb] = await Promise.all([settled(A), settled(B)]); const d = {}
  const nt = (a) => a.filter((l, i) => !/ssg-tooltip/.test(l) && !/ssg-tooltip/.test(a[i - 1] || '')); let x = dl(nt(ga.dom), nt(gb.dom)); if (x) d.dom = x
  for (const k of new Set([...Object.keys(ga.st || {}), ...Object.keys(gb.st || {})])) if (N(ga.st[k]) !== N(gb.st[k])) d['st.' + k] = `A ${String(ga.st[k]).slice(0, 900)}\nB ${String(gb.st[k]).slice(0, 900)}`
  const [ra, rb] = await Promise.all([rest(A, marks[0]), rest(B, marks[1])]); x = dl(ra.log, rb.log); if (x) { if (dl([...ra.log].sort(), [...rb.log].sort())) d.log = x; else soft.push('order ' + x) }
  if (ra.pr.length !== rb.pr.length || ra.pr.some((p, i) => N(p) !== N(rb.pr[i]))) d.print = `A ${ra.pr.length} B ${rb.pr.length} ` + dl((ra.pr.at(-1) || '').split('>'), (rb.pr.at(-1) || '').split('>'))
  if (JSON.stringify(ra.dl) !== JSON.stringify(rb.dl)) d.download = dl((ra.dl.at(-1) || '').split('\n'), (rb.dl.at(-1) || '').split('\n')) || 'count'
  x = dl(A.con, B.con); if (x) d.console = x
  d._marks = [ga.log, gb.log]; return d
}
const soft = []; const real = (d) => Object.keys(d).filter((k) => k !== '_marks')
async function clip(p) { return p.page.evaluate(async () => { try { const it = await navigator.clipboard.read(); const o = {}; for (const i of it) for (const t of i.types) o[t] = await (await i.getType(t)).text(); return JSON.stringify(o) } catch (e) { return 'ERR ' + e.message } }).catch((e) => 'E' + e.message) }
function choose(r, t, opt) {
  const pick = (a) => a[Math.floor(r() * a.length)]; const has = (a) => a && a.length > 0; const x = r(); const G = t.grid || [0, 0, 1500, 900]; const inn = (a) => (a || []).filter((c) => c.p[1] < Math.min(840, G[1] + G[3] - 130) && c.p[1] > G[1] + 130 && c.p[0] < Math.min(1500, G[0] + G[2]) - 90 && c.p[0] > G[0] + 60); const dc = inn(t.cells)
  if (t.popN && x < 0.55) { const y = r(); if (y < 0.62 && has(t.pop)) { const c = pick(t.pop); return { op: 'click', at: c, type: /input:|textarea:/.test(c.n) && !/checkbox|radio/.test(c.t) ? pick(TEXTS) : null } } if (y < 0.8) return { op: 'key', k: pick(['Enter', 'ArrowDown', 'ArrowDown', 'ArrowUp', 'Tab', 'Escape']) }; if (y < 0.93) return { op: 'type', s: pick(TEXTS) }; return { op: 'key', k: 'Escape' } }
  const W = [
    [9, () => has(t.cells) && { op: 'click', at: pick(t.cells) }], [7, () => has(t.cells) && { op: 'dbl', at: pick(t.cells) }], [3, () => has(t.cells) && { op: 'click', at: pick(t.cells), mod: pick(['Shift', 'Control']) }],
    [6, () => has(dc) && { op: 'drag', from: pick(dc), to: pick(dc), mod: r() < 0.2 ? 'Control' : null }],
    [12, () => ({ op: 'edit', s: pick(TEXTS), end: pick(['Enter', 'Tab', 'Escape', 'Shift+Tab', 'Enter', 'Control+Enter']) })],
    [14, () => ({ op: 'key', k: pick(['ArrowDown', 'ArrowUp', 'ArrowLeft', 'ArrowRight', 'Shift+ArrowDown', 'Shift+ArrowRight', 'Control+ArrowDown', 'Control+ArrowRight', 'Control+ArrowLeft', 'Control+Home', 'Control+End', 'Home', 'End', 'PageDown', 'PageUp', 'Tab', 'Enter', 'F2', 'Escape', 'Control+a', 'Shift+Space', 'Control+Space', 'Alt+ArrowDown', 'Shift+F10', 'Shift+F2', 'Space', 'Control+f', 'Control+h', 'Alt+Shift+ArrowDown']) })],
    [8, () => ({ op: 'key', k: pick(['Control+z', 'Control+z', 'Control+y', 'Delete', 'Backspace', 'Control+d', 'Control+r', 'Control+;']) })],
    [5, () => ({ op: 'copy', k: pick(['Control+c', 'Control+c', 'Control+x']) })], [4, () => ({ op: 'key', k: 'Control+v' })], [6, () => ({ op: 'paste', s: pick(PASTES) })],
    [4, () => has(t.headBtns) && { op: 'click', at: pick(t.headBtns) }], [2, () => has(t.heads) && { op: 'click', at: pick(t.heads) }], [5, () => has(dc.filter((c) => c.full)) && { op: 'click', at: pick(dc.filter((c) => c.full)), button: 'right' }],
    [4, () => has(t.hf) && { op: 'click', at: pick(t.hf), type: pick(TEXTS), end: pick(['Enter', 'Escape', 'Tab', 'ArrowDown']) }], [1, () => has(t.hfb) && { op: 'click', at: pick(t.hfb) }], [2, () => has(t.toggles) && { op: 'click', at: pick(t.toggles) }], [2, () => has(t.chk) && { op: 'click', at: pick(t.chk) }], [3, () => has(t.pager) && { op: 'click', at: pick(t.pager) }],
    [4, () => has(t.fill) && has(dc) && { op: 'drag', from: t.fill[0], to: pick(dc) }], [1, () => has(t.fill) && { op: 'dbl', at: t.fill[0] }], [2, () => has(t.bars) && { op: 'click', at: pick(t.bars), type: r() < 0.5 ? pick(TEXTS) : null }],
    [2, () => has(t.resize) && { op: 'dragBy', from: pick(t.resize), dx: Math.round(r() * 160 - 80), dy: 0 }], [2, () => { if (!has(t.grip)) return null; const g = pick(t.grip); return { op: 'drag', from: g, to: pick(/row-drag/.test(g.k + g.n) || g.p[1] > G[1] + 170 ? dc : r() < 0.8 && has(t.heads) ? t.heads.filter((h) => h.p[0] > G[0] + 60 && h.p[0] < G[0] + G[2] - 90) : dc) } }], [5, () => t.grid && { op: 'wheel', at: [t.grid[0] + t.grid[2] / 2, t.grid[1] + t.grid[3] / 2], dx: r() < 0.35 ? Math.round(r() * 1600 - 700) : 0, dy: Math.round(r() * 2400 - 900) }],
    [opt.app ?? 3, () => has(t.app) && { op: 'click', at: pick(t.app), type: null }], [3, () => ({ op: 'api', n: pick(API), a: Math.floor(r() * 1e6) })], [1, () => ({ op: 'export' })],
  ]
  let tot = W.reduce((s, w) => s + w[0], 0), z = r() * tot; for (const [w, f] of W) { z -= w; if (z <= 0) { const o = f(); if (o && (o.op !== 'drag' || o.to)) return o; return { op: 'key', k: 'ArrowDown' } } }
  return { op: 'key', k: 'ArrowDown' }
}
const API = ['saveState', 'applyState', 'undo', 'redo', 'setPage', 'scrollToCell', 'selectRange', 'revert', 'applyRows', 'setCellValues', 'expandAll', 'collapseAll', 'filter', 'sort', 'adv', 'csv', 'print', 'next', 'clearFilter', 'moveRow', 'group', 'startEdit', 'detail', 'replace', 'markSaved', 'rowSel']
const apiFn = async ([n, a]) => {
  const g = __u1.grid; if (!g) return 'nogrid'; const cols = g.getState().columns?.map((c) => c.key) ?? []; const R = (m) => a % Math.max(1, m); const cnt = g.getRowCounts().shown ?? 0; const j = (v) => JSON.stringify(v, (_k, x) => (x === undefined ? '__u' : x))?.slice(0, 3000)
  try {
    switch (n) {
      case 'saveState': window.__saved = JSON.parse(JSON.stringify(g.getState())); return
      case 'applyState': return j(g.applyState(window.__saved ?? { sort: [] }))
      case 'undo': return j(g.undo()); case 'redo': return j(g.redo()); case 'setPage': return j(g.setPage(R(5)))
      case 'scrollToCell': return j(g.scrollToCell(R(cnt), R(cols.length))); case 'selectRange': return j(g.selectRange({ start: { row: R(20), col: R(4) }, end: { row: R(20) + 3, col: R(4) + 2 } }))
      case 'revert': return j(g.revertChanges()); case 'markSaved': { const c = g.getChanges(); g.markChangesSaved(c); return j([c.rowCount, c.cellCount]) }
      case 'applyRows': return j(g.applyRows((p) => p.filter((_, i) => i !== 3), { undoable: a % 2 === 0 }))
      case 'setCellValues': { const k = g.getRowKey(R(cnt)); if (k == null) return; return j(await g.setCellValues([{ rowKey: k, columnKey: cols[R(cols.length)], value: ['7', 7, null, 'zz'][a % 4] }])) }
      case 'expandAll': g.expandAllGroups(); g.expandAllTreeRows(); return; case 'collapseAll': g.collapseAllGroups(); g.collapseAllTreeRows(); return
      case 'filter': return j(g.applyState({ filters: { globalText: '', columnFilters: { [cols[R(cols.length)]]: { kind: 'text', value: '1' } } } }))
      case 'clearFilter': return j(g.applyState({ filters: { globalText: '', columnFilters: {} } })); case 'sort': return j(g.applyState({ sort: [{ key: cols[R(cols.length)], direction: a % 2 ? 'asc' : 'desc' }, { columnKey: cols[R(cols.length)], direction: a % 2 ? 'asc' : 'desc' }].slice(1) }))
      case 'adv': return j(g.applyState({ filters: { globalText: '', columnFilters: {}, advancedFilter: { join: a % 2 ? 'or' : 'and', items: [{ columnKey: cols[0], filter: { kind: 'text', value: '1', mode: 'contains' } }, { join: 'or', items: [{ columnKey: cols[R(cols.length)], filter: { kind: 'text', value: '2' } }] }] } } }))
      case 'csv': g.downloadCsv('x.csv', { scope: ['view', 'selection', 'page', 'raw'][a % 4] }); return j(g.exportCsv({ scope: ['view', 'selection', 'page', 'raw'][a % 4], includeTotalRow: true, includeColumnGroups: true })).slice(0, 2000)
      case 'print': { const p = g.print({ title: 't', scope: ['selection', 'page'][a % 2] }); const r = await Promise.race([p, new Promise((r) => setTimeout(() => r('timeout'), 6000))]); return j(r) }
      case 'next': return j(a % 2 ? g.goToNextChange() : g.goToPrevChange()); case 'moveRow': return j(g.moveRow(R(10), R(7))); case 'group': return j(g.getGroupRows()).slice(0, 300)
      case 'startEdit': return j(g.startEditing()); case 'detail': { const k = g.getRowKey(R(cnt)); return j(g.setDetailRowExpanded(k, true)) }
      case 'replace': g.openFind({ query: '1', replace: true }); return j(await g.replaceNext('9')); case 'rowSel': return a % 2 ? j(g.selectAllRows()) : j(g.clearRowSelection())
    }
  } catch (e) { return 'THROW ' + e.message }
}
async function doOp(p, o) {
  const P = p.page, m = P.mouse, k = P.keyboard; const xy = (t) => (Array.isArray(t) ? t : t.p)
  switch (o.op) {
    case 'click': if (o.mod) await k.down(o.mod); await m.click(...xy(o.at), { button: o.button || 'left' }); if (o.mod) await k.up(o.mod); if (o.type) { if (/フィルター|検索/.test(o.at.n || '')) await k.insertText(o.type); else await k.type(o.type, { delay: 8 }); if (o.end) await k.press(o.end) } return
    case 'dbl': return m.dblclick(...xy(o.at)); case 'drag': { if (o.mod) await k.down(o.mod); await m.move(...xy(o.from)); await m.down(); await m.move(...xy(o.to), { steps: 6 }); await sleep(60); await m.up(); if (o.mod) await k.up(o.mod); return }
    case 'dragBy': await m.move(...xy(o.from)); await m.down(); await m.move(xy(o.from)[0] + o.dx, xy(o.from)[1] + o.dy, { steps: 5 }); await m.up(); return
    case 'edit': await k.type(o.s, { delay: 8 }); return k.press(o.end); case 'type': return k.type(o.s, { delay: 8 }); case 'key': return k.press(o.k)
    case 'copy': await k.press(o.k); await sleep(120); return clip(p); case 'paste': await P.evaluate((s) => navigator.clipboard.writeText(s).catch(() => {}), o.s); await k.press('Control+v'); return
    case 'wheel': await m.move(...o.at); return m.wheel(o.dx, o.dy); case 'api': return P.evaluate(apiFn, [o.n, o.a]); case 'export': return P.evaluate(() => { const s = __export(); window.__lastExport = s; return s.length < 3e6 ? s : __hash(s) })
  }
}
const desc = (o) => { const f = (t) => (t ? (Array.isArray(t) ? t.join(',') : `${t.n}[${t.k || ''}](${t.p})`) : ''); return [o.op, o.k, o.mod, o.button, f(o.at), f(o.from), o.to && '→ ' + f(o.to), o.type && 'type ' + o.type, o.s, o.end, o.n, o.a, o.dx, o.dy].filter((x) => x !== undefined && x !== null && x !== '').join(' ') }
async function run(ua, ub, seed, steps, opt = {}) {
  const [A, B] = await Promise.all([open(ua, 'A'), open(ub, 'B')]); const r = rng(seed); const hist = []; let marks = [0, 0]
  try {
    let d; for (let i = 0; i < 6; i++) { d = await compare(A, B, marks, opt); if (!real(d).length) break; await sleep(1500) } marks = d._marks
    if (real(d).length) return { seed, step: -1, d, hist, A, B }
    for (let i = 0; i < steps; i++) {
      const t = await A.page.evaluate(() => __targets()); const o = opt.ops ? opt.ops(i, t, r) : choose(r, t, opt); if (!o) break; hist.push(desc(o))
      if (opt.verbose) console.log(i, desc(o))
      const [ra, rb] = await Promise.all([doOp(A, o).catch((e) => 'OPERR ' + e.message.split('\n')[0]), doOp(B, o).catch((e) => 'OPERR ' + e.message.split('\n')[0])])
      d = await compare(A, B, marks, opt); let extra = {}
      if (N(ra) !== N(rb)) { const a = N(ra), b = N(rb); let j = 0; while (j < a.length && a[j] === b[j]) j++; j = Math.max(0, j - 200); extra.ret = `@${j}\nA ${a.slice(j, j + 700)}\nB ${b.slice(j, j + 700)}` }
      if (real(d).length) { await sleep(1300); const d2 = await compare(A, B, marks, opt); d = d2 }
      if (!real(d).length && !extra.ret && i % 6 === 5 && !opt.noshot) { const [sa, sb] = await Promise.all([A.page.screenshot({ animations: 'disabled', style: '.ssg-tooltip{visibility:hidden}' }), B.page.screenshot({ animations: 'disabled', style: '.ssg-tooltip{visibility:hidden}' })]); if (!sa.equals(sb)) { await sleep(900); const [s2, s3] = await Promise.all([A.page.screenshot({ animations: 'disabled', style: '.ssg-tooltip{visibility:hidden}' }), B.page.screenshot({ animations: 'disabled', style: '.ssg-tooltip{visibility:hidden}' })]); if (!s2.equals(s3)) { const px = await pix(A.page, s2, s3); if (px.n > 30) extra.shot = JSON.stringify(px) } } }
      Object.assign(d, extra); marks = d._marks
      if (real(d).length) return { seed, step: i, d, hist, A, B }
    }
    return { seed, step: steps, d: {}, hist, A, B }
  } catch (e) { return { seed, step: hist.length, d: { crash: e.stack.slice(0, 500) }, hist, A, B } }
}
async function pix(page, a, b) { return page.evaluate(async ([a, b]) => { const L = async (s) => { const i = await createImageBitmap(await (await fetch('data:image/png;base64,' + s)).blob()); const c = new OffscreenCanvas(i.width, i.height).getContext('2d'); c.drawImage(i, 0, 0); return c.getImageData(0, 0, i.width, i.height) }; const x = await L(a), y = await L(b); let n = 0, l = 1e9, t = 1e9, r = 0, bt = 0; for (let i = 0; i < x.data.length; i += 4) if (Math.abs(x.data[i] - y.data[i]) + Math.abs(x.data[i + 1] - y.data[i + 1]) + Math.abs(x.data[i + 2] - y.data[i + 2]) > 24) { n++; const px = (i / 4) % x.width, py = Math.floor(i / 4 / x.width); l = Math.min(l, px); r = Math.max(r, px); t = Math.min(t, py); bt = Math.max(bt, py) } return { n, box: [l, t, r, bt] } }, [a.toString('base64'), b.toString('base64')]) }
async function close(x) { await x.A?.browser.close().catch(() => {}); await x.B?.browser.close().catch(() => {}) }
module.exports = { run, close, real, open, doOp, compare, settled, clip, sleep, rng, desc, apiFn, N, dl }
if (require.main === module) (async () => {
  const [ua, ub, from, to, steps, tag] = process.argv.slice(2); const out = path.join(__dirname, 'out'); fs.mkdirSync(out, { recursive: true }); const f = path.join(out, `${tag}.txt`); const L = (s) => { fs.appendFileSync(f, s + '\n') }
  const opt = { app: process.env.APP ? +process.env.APP : undefined }
  for (let s = +from; s <= +to; s++) {
    const x = await run(ua, ub, s, +steps, opt); const ks = real(x.d)
    if (soft.length) L('  soft: ' + soft.length + ' ' + soft.splice(0).slice(0, 2).join(' / ').slice(0, 900)); if (!ks.length) { L(`seed ${s} OK ${x.step} steps`); await close(x); continue }
    await x.A.page.screenshot({ path: path.join(out, `${tag}-${s}-A.png`) }).catch(() => {}); await x.B.page.screenshot({ path: path.join(out, `${tag}-${s}-B.png`) }).catch(() => {}); await close(x)
    const aa = await run(ua, ua, s, x.step + 1, opt); await close(aa); const ab = await run(ua, ub, s, x.step + 1, opt); await close(ab)
    L(`\n##### seed ${s} DIV step ${x.step} [${ks}] | A/A: ${real(aa.d).length ? 'ALSO step ' + aa.step + ' [' + real(aa.d) + ']' : 'same'} | A/B again: step ${ab.step} [${real(ab.d)}]`)
    L(x.hist.slice(-14).map((h, i) => `  ${x.hist.length - Math.min(14, x.hist.length) + i}: ${h}`).join('\n')); for (const k of ks) L(`--- ${k}\n${x.d[k]}`)
  }
  L('DONE')
})()
