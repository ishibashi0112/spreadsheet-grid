// 点検の共通部品: ブラウザを開き、コンソールを集め、道具を呼ぶ。
const { chromium } = require('playwright')

const BASE = process.env.BASE ?? 'http://localhost:5302/'

async function open(query = '') {
  const browser = await chromium.launch()
  const page = await browser.newPage({ viewport: { width: 1400, height: 900 }, deviceScaleFactor: 1 })
  const consoleMessages = []
  page.on('console', (m) => consoleMessages.push({ type: m.type(), text: m.text() }))
  page.on('pageerror', (e) => consoleMessages.push({ type: 'pageerror', text: String(e) }))
  await page.goto(BASE + query)
  await page.waitForFunction(() => window.agentTools && window.__app && window.__app.grid())
  await page.waitForSelector('.ssg-body-row')
  const run = (name, input) =>
    page.evaluate(([n, i]) => window.agentTools.execute(n, i), [name, input])
  // 結果を待たずに道具を呼ぶ(confirm の間に人が操作するため)
  const start = (name, input) =>
    page.evaluate(([n, i]) => {
      window.__pendingCall = window.agentTools.execute(n, i)
      return true
    }, [name, input])
  const finish = () => page.evaluate(() => window.__pendingCall)
  const grid = (fn, arg) => page.evaluate(([f, a]) => new Function('g', 'a', `return (${f})(g, a)`)(window.__app.grid(), a), [fn.toString(), arg])
  // 画面に出ている本体の行(左のペインの品番と中央のペインの品名)
  const screenRows = () =>
    page.evaluate(() => {
      const seen = new Map()
      const body = document.querySelector('.ssg-root')?.getBoundingClientRect()
      for (const el of document.querySelectorAll('.ssg-body-row[data-row-key]')) {
        const r = el.getBoundingClientRect()
        const key = el.getAttribute('data-row-key')
        const entry = seen.get(key) ?? { key, top: Math.round(r.top) }
        entry.level = el.hasAttribute('data-ssg-tree-level') ? Number(el.getAttribute('data-ssg-tree-level')) : null
        entry.expanded = el.getAttribute('aria-expanded')
        const box = el.querySelector('.ssg-row-checkbox')
        if (box) entry.checked = box.getAttribute('data-state')
        const name = el.querySelector('[data-ssg-col-key="name"] .ssg-cell-value')
        if (name) entry.name = name.textContent
        seen.set(key, entry)
      }
      return [...seen.values()].filter((e) => !body || (e.top >= body.top && e.top < body.bottom)).sort((a, b) => a.top - b.top)
    })
  const appLog = () => page.evaluate(() => window.__app.log.slice())
  const clearLog = () => page.evaluate(() => { window.__app.log.length = 0 })
  const warnings = () => consoleMessages.filter((m) => m.type === 'warning' || m.type === 'error' || m.type === 'pageerror')
  return { browser, page, run, start, finish, grid, screenRows, appLog, clearLog, consoleMessages, warnings }
}

const show = (label, value) => console.log(`\n=== ${label}\n${JSON.stringify(value, null, 1).slice(0, 6000)}`)

module.exports = { open, show }