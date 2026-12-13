// 新しい props を使わない表で、候補(5804/min19.html)と公開 1.19.0(5814/)を比べる
const { chromium } = require('playwright')
const URL = process.argv[2]
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
;(async () => {
  const browser = await chromium.launch()
  const out = {}
  const msgs = []
  async function open(q) {
    const page = await browser.newPage({ viewport: { width: 1000, height: 700 } })
    page.on('console', (m) => { if (!/vite|DevTools/.test(m.text())) msgs.push(`[${m.type()}] ${m.text()}`) })
    page.on('pageerror', (e) => msgs.push('[pageerror] ' + e.message))
    await page.goto(URL + '?' + q)
    await page.waitForFunction(() => [...document.querySelectorAll('.ssg-body-row[data-row-index="0"]')].some((r) => /名前1|^1/.test(r.textContent) && r.textContent.includes('1')), null, { timeout: 15000 })
    await sleep(300)
    return page
  }
  const cell = (page, i, k) => page.locator(`.ssg-body-row[data-row-index="${i}"] [data-ssg-col-key="${k}"]`).first()
  const text = (page, i, k) => page.evaluate(({ i, k }) => { for (const r of document.querySelectorAll(`.ssg-body-row[data-row-index="${i}"]`)) { const c = r.querySelector(`[data-ssg-col-key="${k}"]`); if (c) return c.textContent } return null }, { i, k })
  const ev = (page) => page.evaluate(() => window.__min.events)
  const notice = (page) => page.evaluate(() => [...document.querySelectorAll('.ssg-grid-notice')].map((n) => n.textContent))
  let p
  // S1
  p = await open('case=server'); await cell(p, 0, 'name').dblclick(); await p.keyboard.press('Control+A'); await p.keyboard.type('新'); await p.keyboard.press('Enter'); await sleep(900)
  out.S1 = { ev: await ev(p), cell: await text(p, 0, 'name'), active: await p.evaluate(() => document.activeElement?.className) }; await p.close()
  // S2
  p = await open('case=server&fail=1'); await cell(p, 0, 'name').dblclick(); await p.keyboard.press('Control+A'); await p.keyboard.type('新'); await p.keyboard.press('Enter'); await sleep(1000)
  out.S2 = { ev: await ev(p), cell: await text(p, 0, 'name'), bar: await p.evaluate(() => document.querySelector('.ssg-root').innerText.match(/保存[^\n]*/g)) }; await p.close()
  // S3
  p = await open('case=server&pagination=1'); await cell(p, 0, 'name').dblclick(); await p.keyboard.press('Control+A'); await p.keyboard.type('新'); await p.click('.ssg-pager-button[aria-label="次のページ"]'); await sleep(1200)
  out.S3 = { ev: await ev(p), range: await p.evaluate(() => document.querySelector('.ssg-pager-range')?.textContent), notice: await notice(p) }; await p.close()
  // S4
  p = await open('case=server'); await cell(p, 0, 'name').dblclick(); await p.keyboard.press('Control+A'); await p.keyboard.type('新'); await p.click('[data-testid="refresh"]'); await sleep(1200)
  out.S4 = { ev: await ev(p), cell: await text(p, 0, 'name'), notice: await notice(p) }; await p.close()
  // S4b noop
  p = await open('case=server'); await cell(p, 0, 'name').dblclick(); await p.keyboard.press('Control+A'); await p.keyboard.type('新'); await p.click('[data-testid="noop"]'); await sleep(1200)
  out.S4b = { ev: (await ev(p)).map((e) => e.type) }; await p.close()
  // S5
  p = await open('case=server&refetch=keep'); await cell(p, 0, 'name').dblclick(); await p.keyboard.press('Control+A'); await p.keyboard.type('新'); await p.evaluate(() => window.__grid.current.refreshServerSide()); await p.keyboard.press('Enter'); await sleep(1500)
  out.S5 = { ev: await ev(p), cell: await text(p, 0, 'name'), notice: await notice(p) }; await p.close()
  // S6
  p = await open('case=server')
  out.S6 = await p.evaluate(async () => { const r = window.__grid.current.setCellValues([{ rowKey: 4, columnKey: 'name', value: 'AI' }]); const t0 = performance.now(); const saved = r.saved ? await r.saved : 'none'; return { written: r.written, skipped: r.skipped, saved, slow: performance.now() - t0 > 300 } })
  out.S6.ev = await ev(p); await p.close()
  // S7 / S8
  p = await open('case=client'); await cell(p, 0, 'id').click(); await p.evaluate(() => window.__grid.current.openFind({ query: '名前', replace: true })); await sleep(400)
  out.S8 = { r: await p.evaluate(() => window.__grid.current.replaceNext('X')) }; await sleep(300); out.S8.ev = await ev(p); out.S8.bar = await p.evaluate(() => document.querySelector('.ssg-find-bar, [role="search"]')?.innerText)
  const r7 = await p.evaluate(async () => await window.__grid.current.replaceAll('')); await sleep(300)
  out.S7 = { r: r7, ev: await ev(p), bar: await p.evaluate(() => document.querySelector('.ssg-find-bar, [role="search"]')?.innerText), notice: await notice(p) }; await p.close()
  // S9 範囲の Delete・Ctrl+Z
  p = await open('case=client'); await cell(p, 0, 'name').click(); await p.keyboard.press('Shift+ArrowDown'); await p.keyboard.press('Shift+ArrowRight'); await p.keyboard.press('Delete'); await sleep(200)
  out.S9 = { ev: await ev(p), cells: [await text(p, 0, 'name'), await text(p, 1, 'email')] }; await p.keyboard.press('Control+z'); await sleep(200); out.S9.undo = [await text(p, 0, 'name'), await text(p, 1, 'email')]; await p.close()
  // S10 セル単位: 編集中の Tab を続けて
  p = await open('case=client'); await cell(p, 0, 'name').dblclick(); for (let i = 0; i < 3; i++) await p.keyboard.press('Tab'); await sleep(200)
  out.S10 = { active: await p.evaluate(() => [document.activeElement?.className, document.querySelector('[aria-selected="true"][data-ssg-col-key]')?.getAttribute('data-ssg-col-key')]), ev: await ev(p) }; await p.close()
  console.log(JSON.stringify(out, null, 1))
  console.log('console:', msgs.join('\n'))
  await browser.close()
})()
