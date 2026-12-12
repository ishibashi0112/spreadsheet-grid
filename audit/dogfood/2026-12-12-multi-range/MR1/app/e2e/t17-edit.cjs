const L = require('./lib.cjs')
const show = async (page, label) => { const s = await L.snapshot(page); console.log(label.padEnd(30), s.ranges.map(L.fmtRange).join(' '), '| active', JSON.stringify(s.active), '| bar', s.bar.filter((b) => b.startsWith('範囲')).join(' ')); return s }
const dump = async (page, from) => { const log = await page.evaluate(() => window.__app.log); for (const e of log.slice(from)) console.log('   diff', e.diffs.map((d) => `${d.id}.${d.key}: ${JSON.stringify(d.from)} -> ${JSON.stringify(d.to)}`).join('; ')); return log.length }
const setup = async (page) => { await page.keyboard.press('Escape'); await page.keyboard.press('Escape'); await L.drag(page, ['EX-00001', 'applicant'], ['EX-00003', 'applicant']); await L.drag(page, ['EX-00006', 'approved'], ['EX-00008', 'approved'], ['Control']); await L.drag(page, ['EX-00002', 'approved'], ['EX-00004', 'approved'], ['Control']) }
;(async () => {
  for (const ext of (process.env.EXT ? [Number(process.env.EXT)] : [5])) {
    const { browser, page, logs } = await L.open({ url: `${process.env.BASE || 'http://localhost:5791/'}?ext=${ext}&mr=${process.env.MR ?? 1}` })
    let n = 0
    await setup(page); await show(page, `setup (ext row ${ext + 1})`)
    await page.click('[data-testid="external"]'); await page.waitForTimeout(200)
    await show(page, '  after external rows change')
    if (ext === 5) {
      // Space(承認のチェックボックス)
      await setup(page); n = (await page.evaluate(() => window.__app.log.length))
      await page.keyboard.press('Space'); await page.waitForTimeout(200); n = await dump(page, n)
      await show(page, '  after Space')
      // 打って Enter
      await setup(page); await L.click(page, 'EX-00002', 'applicant', ['Control'])
      await page.keyboard.type('NEWNAME'); await page.keyboard.press('Enter'); await page.waitForTimeout(200)
      n = await dump(page, n); await show(page, '  after type+Enter')
      // ダブルクリックで前の範囲のセルを編集
      await setup(page); const p = await L.cellCenter(page, 'EX-00002', 'applicant'); await page.keyboard.down('Control'); await page.mouse.dblclick(p.x, p.y); await page.keyboard.up('Control'); await page.waitForTimeout(200)
      await show(page, '  after ctrl+dblclick (editor?)'); console.log('   editor', await page.evaluate(() => !!document.querySelector('.ssg-cell-editor')))
      await page.keyboard.press('Escape')
      await setup(page); const p2 = await L.cellCenter(page, 'EX-00002', 'applicant'); await page.mouse.dblclick(p2.x, p2.y); await page.waitForTimeout(200)
      await show(page, '  after dblclick B2'); console.log('   editor', await page.evaluate(() => !!document.querySelector('.ssg-cell-editor')))
      await page.keyboard.press('Escape')
      // onStateChange / getState
      await setup(page)
      console.log('   getState().selection', JSON.stringify(await page.evaluate(() => window.__app.grid().getState().selection)), 'stateLog', JSON.stringify(await page.evaluate(() => window.__stateLog.map((s) => Object.keys(s)))))
      // チェックボックスを押す(前の範囲の中)
      await setup(page); n = (await page.evaluate(() => window.__app.log.length))
      const cb = await page.locator('[data-row-key="EX-00007"] [data-ssg-col-key="approved"] [role="checkbox"]').boundingBox()
      await page.mouse.click(cb.x + cb.width / 2, cb.y + cb.height / 2); await page.waitForTimeout(200)
      n = await dump(page, n); await show(page, '  after click checkbox in extra range')
    }
    console.log(logs.join('\n'))
    await browser.close()
  }
})()
