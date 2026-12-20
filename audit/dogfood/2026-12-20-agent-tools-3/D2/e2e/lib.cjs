// 点検の共通部品: ブラウザを開き、コンソールを集め、道具とハンドルを呼ぶ。
const { chromium } = require('playwright')

const BASE = process.env.BASE ?? 'http://localhost:5312/'

async function open(query = '', { policy = 'yes' } = {}) {
  const browser = await chromium.launch()
  const page = await browser.newPage({ viewport: { width: 1400, height: 900 }, deviceScaleFactor: 1 })
  const consoleMessages = []
  page.on('console', (m) => consoleMessages.push({ type: m.type(), text: m.text() }))
  page.on('pageerror', (e) => consoleMessages.push({ type: 'pageerror', text: String(e) }))
  await page.goto(BASE + query)
  await page.waitForFunction(() => window.agentTools && window.__app && window.grid)
  await page.waitForSelector('.ssg-body-row')
  await page.evaluate((p) => {
    window.__app.confirmPolicy.value = p
  }, policy)
  const run = (name, input) => page.evaluate(([n, i]) => window.agentTools.execute(n, i), [name, input])
  // 結果を待たずに道具を呼ぶ(confirm の間に人が操作するため)
  const start = (name, input, slot = 'p') =>
    page.evaluate(([n, i, s]) => {
      window.__pending = window.__pending || {}
      window.__pending[s] = window.agentTools.execute(n, i)
      return true
    }, [name, input, slot])
  const finish = (slot = 'p') => page.evaluate((s) => window.__pending[s], slot)
  // ハンドルを呼ぶ(関数の文字で渡す)
  const grid = (fn, arg) =>
    page.evaluate(([f, a]) => new Function('g', 'a', 'app', `return (${f})(g, a, app)`)(window.grid, a, window.__app), [fn.toString(), arg])
  // 画面に出ている本体の行(行のキー・品番・品名・追加の印)
  const screenRows = () =>
    page.evaluate(() => {
      const seen = new Map()
      const body = document.querySelector('.ssg-root')?.getBoundingClientRect()
      for (const el of document.querySelectorAll('.ssg-body-row[data-row-key]')) {
        const r = el.getBoundingClientRect()
        const key = el.getAttribute('data-row-key')
        const entry = seen.get(key) ?? { key, top: Math.round(r.top) }
        if (el.classList.contains('ssg-body-row--added')) entry.added = true
        if (el.classList.contains('ssg-body-row--unsaved')) entry.unsaved = true
        const code = el.querySelector('[data-ssg-col-key="code"]')
        if (code) entry.code = code.textContent
        const name = el.querySelector('[data-ssg-col-key="name"]')
        if (name) entry.name = name.textContent
        const notes = [...el.querySelectorAll('.ssg-body-cell--has-note')].map((c) => c.getAttribute('data-ssg-col-key'))
        if (notes.length) entry.notes = [...(entry.notes ?? []), ...notes]
        seen.set(key, entry)
      }
      return [...seen.values()].filter((e) => !body || (e.top >= body.top && e.top < body.bottom)).sort((a, b) => a.top - b.top)
    })
  const appLog = () => page.evaluate(() => window.__app.log.slice())
  const clearLog = () => page.evaluate(() => { window.__app.log.length = 0 })
  const warnings = () => consoleMessages.filter((m) => m.type === 'warning' || m.type === 'error' || m.type === 'pageerror')
  const frames = (n = 3) => page.evaluate((k) => new Promise((r) => { let i = 0; const f = () => (++i >= k ? r(true) : requestAnimationFrame(f)); requestAnimationFrame(f) }), n)
  return { browser, page, run, start, finish, grid, screenRows, appLog, clearLog, consoleMessages, warnings, frames }
}

const show = (label, value) => console.log(`\n=== ${label}\n${JSON.stringify(value, null, 1).slice(0, 6000)}`)

module.exports = { open, show }