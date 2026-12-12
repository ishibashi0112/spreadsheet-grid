const L = require('./lib.cjs')
const notice = (page) => page.evaluate(() => [...document.querySelectorAll('.ssg-grid-notice')].map((e) => e.textContent))
;(async () => {
  const { browser, page, logs } = await L.open()
  const setClip = (t) => page.evaluate((t) => navigator.clipboard.writeText(t), t)
  const clip = () => page.evaluate(() => navigator.clipboard.readText())
  const cases = [
    ['行がそろう(後に足した方が左)', async () => { await L.drag(page, ['EX-00001', 'amount'], ['EX-00003', 'amount']); await L.drag(page, ['EX-00001', 'applicant'], ['EX-00003', 'applicant'], ['Control']) }],
    ['列がそろう(下を先に)', async () => { await L.drag(page, ['EX-00005', 'applicant'], ['EX-00006', 'applicant']); await L.drag(page, ['EX-00001', 'applicant'], ['EX-00002', 'applicant'], ['Control']) }],
    ['そろわない', async () => { await L.click(page, 'EX-00001', 'applicant'); await L.click(page, 'EX-00005', 'amount', ['Control']) }],
    ['重なる', async () => { await L.drag(page, ['EX-00001', 'applicant'], ['EX-00003', 'applicant']); await L.drag(page, ['EX-00002', 'applicant'], ['EX-00004', 'applicant'], ['Control']) }],
    ['同じ範囲 2 つ', async () => { await L.click(page, 'EX-00001', 'applicant'); await L.click(page, 'EX-00001', 'applicant', ['Control']) }],
    ['行がそろう 3 つ(固定列をまたぐ)', async () => { await L.drag(page, ['EX-00002', 'note'], ['EX-00003', 'note']); await L.drag(page, ['EX-00002', 'id'], ['EX-00003', 'id'], ['Control']); await L.drag(page, ['EX-00002', 'taxType'], ['EX-00003', 'approved'], ['Control']) }],
    ['列見出し 2 つ', async () => { await L.clickAt(page, await L.colHeader(page, 'amount')); await L.clickAt(page, await L.colHeader(page, 'applicant'), ['Control']) }],
    ['行番号 2 つ', async () => { await L.clickAt(page, await L.rowHeader(page, 'EX-00004')); await L.clickAt(page, await L.rowHeader(page, 'EX-00002'), ['Control']) }],
    ['行番号と同じ行のセル', async () => { await L.clickAt(page, await L.rowHeader(page, 'EX-00004')); await L.click(page, 'EX-00002', 'applicant', ['Control']) }],
  ]
  for (const [name, fn] of cases) {
    await page.keyboard.press('Escape')
    await setClip('(前の中身)')
    try { await fn() } catch (e) { console.log(name, 'ERR', e.message); continue }
    const s = await L.snapshot(page)
    await page.keyboard.press('Control+c')
    await page.waitForTimeout(200)
    const c = await clip()
    console.log(`== ${name}: ${s.ranges.map(L.fmtRange).join(' ')} | bar ${s.bar.slice(-3).join(' / ')}`)
    console.log('   clip:', JSON.stringify(c.length > 300 ? c.slice(0, 300) + '…(' + c.length + ')' : c), 'notice:', await notice(page))
    const ex = await page.evaluate(() => { const d = window.__app.grid().getExportData({ scope: 'selection' }); return { cols: d.columns?.map((c) => c.key ?? c), rows: d.rows?.length } })
    console.log('   export(selection):', JSON.stringify(ex))
  }
  console.log(logs.join('\n'))
  await browser.close()
})()
