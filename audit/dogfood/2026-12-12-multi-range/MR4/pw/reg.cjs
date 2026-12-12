// multiRangeSelection を書かない表で、公開版 1.18.0 と同じ操作の結果を比べる
const L = require('./lib.cjs')
const { chromium } = require('playwright')
async function run(base, tab) {
  const browser = await chromium.launch()
  const context = await browser.newContext({ viewport: { width: 1900, height: 900 } })
  await context.grantPermissions(['clipboard-read', 'clipboard-write'], { origin: base })
  const page = await context.newPage()
  const logs = []
  page.on('console', (m) => logs.push(`[${m.type()}] ${m.text()}`))
  page.on('pageerror', (e) => logs.push(`[pageerror] ${e.message}`))
  await page.goto(`${base}/?multi=omit&fail=0&delay=50-80&tab=${tab}`)
  await page.waitForSelector('[role="row"][data-row-index="16"] [data-ssg-col-key="name"]')
  await page.waitForTimeout(900)
  const out = []
  const snap = async (label) => {
    out.push(label + ' sel=' + JSON.stringify(await page.evaluate(() => window.__mr4.grid.current.getSelection())))
    out.push(label + ' active=' + JSON.stringify(await page.evaluate(() => window.__mr4.grid.current.getActiveCell?.())))
    out.push(label + ' aria=' + (await L.ariaSelected(page)).join(' '))
    out.push(label + ' bar=' + (await L.bottomBar(page)))
    out.push(label + ' overlays=' + JSON.stringify(await L.overlayReport(page)))
  }
  await L.click(page, 1, 'name'); await snap('1 click')
  await L.click(page, 4, 'contact', 'Control'); await snap('2 ctrl-click')
  await L.drag(page, 6, 'name', 8, 'contact', 'Control'); await snap('3 ctrl-drag')
  await L.headerClick(page, 'rank', 'Control'); await snap('4 ctrl-header')
  await L.rowHeaderClick(page, 10, 'Control'); await snap('5 ctrl-rowheader')
  await L.drag(page, 2, 'name', 3, 'prefecture'); await L.click(page, 3, 'contact', 'Control'); await snap('6 ctrl-click inside range')
  await page.keyboard.press('Control+c'); await page.waitForTimeout(200)
  out.push('7 clip=' + JSON.stringify(await page.evaluate(() => navigator.clipboard.readText())))
  await L.drag(page, 2, 'memo', 3, 'memo'); await L.clearLog(page)
  await page.keyboard.press('Delete'); await page.waitForTimeout(500)
  out.push('8 delete log=' + JSON.stringify((await L.log(page)).filter((e) => e.kind !== 'toolCall')))
  await page.keyboard.press('Escape'); await snap('9 esc')
  const ctx = await L.center(page, 5, 'name')
  await page.mouse.click(ctx.x, ctx.y, { button: 'right' }); await page.waitForTimeout(300)
  out.push('10 menu=' + JSON.stringify(await page.evaluate(() => [...document.querySelectorAll('[role="menu"] [role^="menuitem"]')].map((e) => e.textContent.trim() + (e.getAttribute('aria-disabled') === 'true' ? '(x)' : '')))))
  await page.keyboard.press('Escape')
  out.push('logs=' + L.noise(logs).join(' / '))
  await browser.close()
  return out
}
;(async () => {
  for (const tab of ['server', 'client']) {
    const a = await run('http://127.0.0.1:5784', tab)
    const b = await run('http://127.0.0.1:5794', tab)
    console.log(`== ${tab}: ${a.length} lines`)
    for (let i = 0; i < Math.max(a.length, b.length); i++) {
      if (a[i] !== b[i]) console.log('DIFF\n 1.18.0: ' + a[i] + '\n cand  : ' + b[i])
    }
    console.log(a.filter((l) => /^(2|3|4|5|6) .*sel=/.test(l)).join('\n'))
  }
})()
