const { open, sleep, waitLoaded, serverLog } = require('./lib.cjs')
;(async () => {
  const { browser, page, consoleMsgs } = await open()
  const out = {}
  try {
    await waitLoaded(page)
    await sleep(300)
    // confirm カードを自動で OK する(画面のボタン)
    const autoOk = setInterval(() => page.click('[data-testid="confirm-ok"]', { timeout: 200 }).catch(() => {}), 300)
    await page.evaluate(() => { window.__serverConfig.failSaves = true; window.__serverConfig.saveDelay = [500, 500] })
    out.failWrite = await page.evaluate(() => window.__agentTools.execute('customers_set_cells', { edits: [{ rowKey: 2, column: 'city', value: 'AgentFail' }] }))
    out.cellAfterFail = await page.evaluate(() => document.querySelector('.ssg-body-row[data-row-key="2"] [data-ssg-col-key="city"]')?.textContent)
    await page.evaluate(() => { window.__serverConfig.failSaves = false })
    // 読み込んでいない行のキー
    out.unloadedWrite = await page.evaluate(() => window.__agentTools.execute('customers_set_cells', { edits: [{ rowKey: 79999, column: 'city', value: 'Far' }] }))
    out.db79999 = await page.evaluate(() => window.__customers[79998].city)
    // 読む: 遠くの位置
    out.readFar = await page.evaluate(async () => { const r = await window.__agentTools.execute('customers_read_rows', { start: 50000, count: 2, columns: ['code', 'city'] }); return JSON.stringify(r).slice(0, 400) })
    out.go = await page.evaluate(async () => JSON.stringify(await window.__agentTools.execute('customers_go_to_row', { rowKey: 12345, column: 'city' })).slice(0, 300))
    await sleep(1500)
    out.bottom = await page.evaluate(() => document.querySelector('.ssg-bar--bottom')?.textContent)
    out.sel = await page.evaluate(async () => JSON.stringify(await window.__agentTools.execute('customers_read_selection', {})).slice(0, 400))
    clearInterval(autoOk)
  } catch (e) { out.error = String(e.stack || e) }
  out.console = consoleMsgs.filter((m) => !m.includes('[vite]') && !m.includes('React DevTools') && !m.includes('find の replace'))
  console.log(JSON.stringify(out, null, 1))
  await browser.close()
})()
