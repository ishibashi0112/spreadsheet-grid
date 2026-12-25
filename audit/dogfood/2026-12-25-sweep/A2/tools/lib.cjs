const { chromium } = require('playwright')
const FW = { react: 'http://127.0.0.1:5400/', solid: 'http://127.0.0.1:5401/' }
exports.start = async (fw, opt = {}) => {
  const b = await chromium.launch()
  const c = await b.newContext({ viewport: { width: 1300, height: 900 }, permissions: ['clipboard-read', 'clipboard-write'], ...opt })
  const page = await c.newPage(); page.setDefaultTimeout(5000)
  const errs = []
  page.on('pageerror', e => errs.push('PAGEERR ' + e.message)); page.on('console', m => { if (/error|warning/.test(m.type())) errs.push(m.type() + ' ' + m.text().slice(0, 300)) })
  await page.goto(FW[fw], { timeout: 90000 }); await page.waitForFunction(() => window.ready, null, { timeout: 90000 })
  const u = { fw, b, page, errs, res: [] }
  u.mount = async (src = '{}', ms = 200) => { errs.length = 0; await page.evaluate(s => window.mount(s), src); await page.waitForSelector('.ssg-root'); await page.waitForTimeout(ms) }
  u.cell = (r, k) => page.locator(`.ssg-body-row[data-row-index="${r}"] .ssg-body-cell[data-ssg-col-key="${k}"]`).first()
  u.head = k => page.locator(`.ssg-header-cell[data-ssg-col-key="${k}"]`).first()
  u.click = async (r, k, o) => { if (!(await u.cell(r, k).count())) { await page.evaluate(([r]) => window.grid.scrollToRow(r, { align: 'center' }), [r]); await page.waitForTimeout(100) } await u.cell(r, k).click(o); await page.waitForTimeout(40) }
  u.key = async (...ks) => { for (const k of ks) { await page.keyboard.press(k); await page.waitForTimeout(60) } }
  u.type = async t => { await page.keyboard.type(t); await page.waitForTimeout(60) }
  u.ev = (f, a) => page.evaluate(f, a)
  u.act = () => page.evaluate(() => { const a = window.grid.getActiveCell(); return a ? a.row + ',' + a.col : null })
  u.sel = () => page.evaluate(() => JSON.stringify(window.grid.getSelection()))
  u.logs = n => page.evaluate(n => window.log.filter(e => !n || e[0] === n), n)
  u.clear = () => page.evaluate(() => { window.log.length = 0 })
  u.row = i => page.evaluate(i => window.rows()[i], i)
  u.wait = ms => page.waitForTimeout(ms)
  u.clip = t => page.evaluate(t => navigator.clipboard.writeText(t), t)
  u.read = () => page.evaluate(() => navigator.clipboard.readText())
  u.ok = (id, cond, detail) => { u.res.push([id, !!cond, detail]); if (!cond) console.log(`FAIL [${fw}] ${id}`, detail === undefined ? '' : JSON.stringify(detail)) }
  u.eq = (id, got, want) => u.ok(id, JSON.stringify(got) === JSON.stringify(want), { got, want })
  u.group = async (name, fn) => { try { await fn() } catch (e) { u.ok(name + ' (例外)', false, String(e.message).slice(0, 400)) } }
  u.end = async () => { console.log(`== [${fw}] ${u.res.filter(r => r[1]).length}/${u.res.length}`); await b.close() }
  return u
}
exports.run = async (fn, opt) => { for (const fw of (process.env.FW ?? 'react,solid').split(',')) { const u = await exports.start(fw, opt); await fn(u); await u.end() } }