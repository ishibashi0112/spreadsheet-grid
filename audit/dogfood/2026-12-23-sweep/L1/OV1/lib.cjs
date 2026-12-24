const { chromium } = require('playwright')
module.exports = async (port, run) => {
  const b = await chromium.launch()
  const cx = await b.newContext({ viewport: { width: 1300, height: 800 } })
  await cx.grantPermissions(['clipboard-read', 'clipboard-write'], { origin: new URL(process.env.BASE).origin })
  const p = await cx.newPage()
  p.setDefaultTimeout(4000)
  let pass = 0, total = 0; const errors = [], logs = []
  p.on('pageerror', (e) => errors.push(String(e)))
  p.on('console', (m) => { logs.push(m.text()); if (m.type() === 'error') errors.push(m.text()) })
  const h = {
    p, errors, logs,
    ok(name, cond, got) { total++; if (cond) pass++; console.log((cond ? 'ok   ' : 'FAIL ') + name + (cond ? '' : '  got: ' + JSON.stringify(got))) },
    eq(name, got, want) { h.ok(name + ' = ' + JSON.stringify(want), JSON.stringify(got) === JSON.stringify(want), got) },
    info(name, v) { console.log('info ' + name + ': ' + JSON.stringify(v)) },
    async open(v) { await p.goto(`${process.env.BASE}?v=${v}`); await p.waitForSelector('[role=gridcell]'); await p.waitForTimeout(250) },
    cell: (row, col) => p.locator(`[data-pane=center][data-row-key="${row}"] [role=gridcell][data-ssg-col-key="${col}"]`),
    async click(row, col, o) { await h.cell(row, col).click(o); await p.waitForTimeout(30) },
    async key(...ks) { for (const k of ks) { await p.keyboard.press(k); await p.waitForTimeout(60) } },
    async type(t) { await p.keyboard.type(t); await p.waitForTimeout(60) },
    val: (row, col) => p.evaluate(([r, c]) => { const v = window.rows.find((x) => x.id === r)?.[c]; return v instanceof Date ? 'Date:' + v.getTime() : v === undefined ? 'undefined' : v }, [row, col]),
    text: async (row, col) => (await h.cell(row, col).innerText()).trim(),
    clip: (t) => p.evaluate((t) => navigator.clipboard.writeText(t), t),
    readClip: () => p.evaluate(() => navigator.clipboard.readText()),
    async paste(row, col, t) { await h.clip(t); await h.click(row, col); await h.key('Control+v'); await p.waitForTimeout(80) },
    skipped: () => p.evaluate(() => { const s = window.skipped; window.skipped = []; return s }),
    order: () => p.$$eval('[data-pane=center][data-row-key]', (e) => e.map((x) => +x.dataset.rowKey || x.dataset.rowKey)),
    notice: () => p.evaluate(() => document.body.innerText.includes('文字では書き換えられません')),
    async columnFilter(col) { await p.locator(`[role=columnheader][data-ssg-col-key="${col}"]`).hover(); await p.locator(`[role=columnheader][data-ssg-col-key="${col}"] .ssg-icon-btn[aria-haspopup=menu]`).click(); await p.waitForTimeout(150) },
  }
  try { await run(h) } catch (e) { total++; console.log('FAIL 例外 ' + e.stack.split('\n').slice(0, 6).join(' | ')); }
  h.eq('ページの例外・console.error', errors, [])
  console.log(`${pass}/${total}`)
  await b.close()
}
