const { chromium } = require('playwright')
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
async function run(base) {
  const browser = await chromium.launch()
  const page = await browser.newPage({ viewport: { width: 1400, height: 900 } })
  const logs = []
  page.on('console', (m) => logs.push(`[${m.type()}] ${m.text()}`))
  page.on('pageerror', (e) => logs.push(`[pageerror] ${e.message}`))
  await page.goto(base + '/?plain')
  await page.evaluate(() => { window.__serverConfig.failMode = 'off' })
  const idle = async () => { let last = -1; for (let i = 0; i < 40; i++) { const n = await page.evaluate(() => window.__serverLog.length); const l = await page.evaluate(() => window.__grid.current.getRowCounts().loading); if (n === last && !l) return; last = n; await sleep(700) } }
  await sleep(1200); await idle()
  const out = {}
  out.initial = await page.evaluate(() => window.__serverLog.map(e => [e.startIndex, e.endIndex, JSON.stringify(e.query)]))
  out.state0 = await page.evaluate(() => window.__grid.current.getState().filters)
  // 列フィルターを popover から: ランク で C を外す
  const s0 = await page.evaluate(() => ({ srv: window.__serverLog.length, f: window.__log.filters.length, st: window.__log.states.length }))
  await page.evaluate(() => window.__grid.current.applyState({ filters: { columnFilters: { rank: { kind: 'set', mode: 'exclude', values: ['C'] } } } }))
  await sleep(500); await idle()
  await page.fill('.ssg-bar-input', '工業'); await sleep(900); await idle()
  await page.locator('.ssg-header-cell', { hasText: '年間売上' }).first().click(); await sleep(400); await idle()
  out.after = await page.evaluate((s0) => ({ srv: window.__serverLog.length - s0.srv, f: window.__log.filters.length - s0.f, st: window.__log.states.length - s0.st, q: window.__serverLog.at(-1).query, filters: window.__grid.current.getState().filters, sort: window.__grid.current.getState().sort, counts: window.__grid.current.getRowCounts() }), s0)
  out.top = await page.evaluate(() => [...document.querySelectorAll('.ssg-root [class*=bar-chip], .ssg-root [class*=summary]')].map(e => e.textContent).slice(0, 8))
  out.chips = await page.$$eval('.ssg-filter-chip', (els) => els.map((e) => e.textContent))
  // tool panel
  await page.evaluate(() => window.__grid.current.openToolPanel?.('filters'))
  await sleep(600)
  out.toolpanel = await page.evaluate(() => { const p = document.querySelector('.ssg-toolpanel'); return p ? { w: Math.round(p.getBoundingClientRect().width), text: p.innerText.slice(0, 200) } : null })
  await page.keyboard.press('Escape'); await sleep(300)
  // chip x focus
  await page.locator('.ssg-filter-chip .ssg-filter-chip-clear').first().click(); await sleep(500)
  out.chipXFocus = await page.evaluate(() => document.activeElement?.tagName + '.' + document.activeElement?.className)
  // Ctrl+P on a cell
  await page.click('.ssg-body-row[data-pane=center] [data-ssg-col-key=company] >> nth=0'); await sleep(200)
  out.ctrlP = await page.evaluate(() => { let prevented = null; const h = (e) => { prevented = e.defaultPrevented }; window.addEventListener('keydown', h); return new Promise(r => { setTimeout(() => { window.removeEventListener('keydown', h); r(prevented) }, 300) }) }).catch(() => 'n/a')
  // Ctrl+P は実際に押すと Chromium が印刷ダイアログを出さない(headless)ので、keydown を監視して押す
  await page.evaluate(() => { window.__kd = null; window.addEventListener('keydown', (e) => { if (e.key === 'p') setTimeout(() => { window.__kd = e.defaultPrevented }, 0) }, { capture: false }) })
  await page.keyboard.press('Control+p'); await sleep(300)
  out.ctrlPPrevented = await page.evaluate(() => window.__kd)
  // ask
  const a0 = await page.evaluate(() => window.__serverLog.length)
  await page.fill('.ssg-ask-input', '関東の S ランク'); await page.keyboard.press('Enter'); await sleep(1600); await idle()
  out.ask = await page.evaluate((a0) => ({ srv: window.__serverLog.length - a0, filters: window.__grid.current.getState().filters, bar: document.querySelector('.ssg-ask')?.innerText.replace(/\n/g, ' | ') }), a0)
  out.getView = await page.evaluate(async () => { const t = window.__agent.tools.find(t => t.name === 'customers_get_view'); const r = await t.execute({}); return { other: r.otherConditions, view: r.view } })
  out.logs = logs.filter(l => !l.includes('[vite]') && !l.includes('DevTools'))
  await browser.close()
  return out
}
;(async () => {
  const a = await run('http://localhost:5894')
  const b = await run('http://localhost:5814')
  console.log(JSON.stringify(b).slice(0, 2500))
  for (const k of Object.keys(a)) {
    const sa = JSON.stringify(a[k]), sb = JSON.stringify(b[k])
    console.log((sa === sb ? 'SAME ' : 'DIFF ') + k)
    if (sa !== sb) { console.log('  1.20.0 :', sa.slice(0, 900)); console.log('  cand   :', sb.slice(0, 900)) }
  }
})()
