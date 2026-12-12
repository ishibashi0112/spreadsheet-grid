const L = require('./lib.cjs')
const { chromium } = require('playwright')
const dump = async (page, from) => {
  const log = await page.evaluate(() => window.__app.log)
  console.log(`  onRowsChange calls: ${log.length - from}`)
  for (const e of log.slice(from)) console.log('  ' + e.diffs.map((d) => `${d.id}.${d.key}: ${JSON.stringify(d.from)} -> ${JSON.stringify(d.to)}`).join('\n  '))
  return log.length
}
const notice = (page) => page.evaluate(() => [...document.querySelectorAll('.ssg-grid-notice')].map((e) => e.textContent))
const rclick = async (page, rowKey, colKey) => { const p = await L.cellCenter(page, rowKey, colKey); await page.mouse.click(p.x, p.y, { button: 'right' }); await page.waitForTimeout(200) }
const choose = async (page, text) => { await page.locator('[role="menu"] [role^="menuitem"]', { hasText: text }).first().click(); await page.waitForTimeout(300) }
const setup = async (page) => { await page.keyboard.press('Escape'); await L.drag(page, ['EX-00001', 'applicant'], ['EX-00002', 'applicant']); await L.click(page, 'EX-00005', 'note', ['Control']) }
;(async () => {
  const { browser, page, logs } = await L.open()
  let n = 0
  await page.evaluate(() => navigator.clipboard.writeText('(前)'))
  await setup(page); await rclick(page, 'EX-00005', 'note'); await choose(page, '切り取り')
  console.log('menu cut: notice', await notice(page), 'clip', JSON.stringify(await page.evaluate(() => navigator.clipboard.readText())))
  await page.waitForTimeout(4000)
  await setup(page); await rclick(page, 'EX-00005', 'note'); await choose(page, 'コピー')
  console.log('menu copy (misaligned): notice', await notice(page), 'clip', JSON.stringify(await page.evaluate(() => navigator.clipboard.readText())))
  await page.waitForTimeout(4000)
  await page.evaluate(() => navigator.clipboard.writeText('メニュー貼り付け'))
  await setup(page); await rclick(page, 'EX-00005', 'note'); await choose(page, '貼り付け')
  n = await dump(page, n)
  console.log('  ranges', (await L.snapshot(page)).ranges.map(L.fmtRange), 'notice', await notice(page))
  await page.waitForTimeout(4000)
  await page.evaluate(() => navigator.clipboard.writeText('a\tb'))
  await setup(page); await rclick(page, 'EX-00005', 'note'); await choose(page, '貼り付け')
  n = await dump(page, n)
  console.log('  2-cell paste via menu: notice', await notice(page))
  await browser.close()

  // クリップボードを読めない環境(権限なし)
  const b2 = await chromium.launch()
  const ctx = await b2.newContext({ viewport: { width: 1400, height: 800 } })
  const p2 = await ctx.newPage()
  const logs2 = []
  p2.on('console', (m) => { if (m.type() !== 'debug') logs2.push(m.text()) })
  await p2.goto('http://localhost:5791/'); await p2.waitForSelector('.ssg-body-cell'); await p2.waitForTimeout(500)
  await setup(p2); await rclick(p2, 'EX-00002', 'applicant'); await choose(p2, '貼り付け')
  await p2.waitForTimeout(500)
  console.log('no-permission paste: notice', await notice(p2), 'ranges', (await L.snapshot(p2)).ranges.map(L.fmtRange))
  await p2.screenshot({ path: '/tmp/dogfood-mr/MR1/shots/09-paste-fallback.png' })
  // ここで Ctrl+V (中身はページ内の copy から) — 合成 paste イベントで
  await p2.evaluate(() => { const dt = new DataTransfer(); dt.setData('text/plain', 'FB'); document.activeElement.dispatchEvent(new ClipboardEvent('paste', { clipboardData: dt, bubbles: true, cancelable: true })) })
  await p2.waitForTimeout(300)
  const log = await p2.evaluate(() => window.__app.log)
  console.log('after synthetic paste', JSON.stringify(log.map((e) => e.diffs.map((d) => `${d.id}.${d.key}->${d.to}`))), 'active el', await p2.evaluate(() => document.activeElement?.className))
  console.log(logs.join('\n'), logs2.join('\n'))
  await b2.close()
})()
