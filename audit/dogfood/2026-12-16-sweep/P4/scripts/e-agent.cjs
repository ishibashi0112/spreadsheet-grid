const { open, sleep, waitLoaded, serverLog } = require('./lib.cjs')
const lang = process.argv[2] || 'ja'
;(async () => {
  const { browser, page, consoleMsgs } = await open()
  const out = {}
  try {
    await waitLoaded(page)
    if (lang === 'en') { await page.click('[data-testid="lang-en"]'); await sleep(500) }
    await sleep(500)
    // 先に詳細フィルター(見せない条件)と creditLimit の列フィルターを入れておく
    await page.evaluate(() => window.__grid.current.applyState({ filters: { globalText: '', columnFilters: { creditLimit: { kind: 'number', raw: '>=1000000', parsed: { mode: 'comparison', operator: '>=', value: 1000000 } } }, advancedFilter: { join: 'and', items: [{ columnKey: 'rank', filter: { kind: 'set', mode: 'include', values: ['S', 'A'] } }] } } }))
    await sleep(1500)
    out.stateBefore = await page.evaluate(() => window.__grid.current.getState().filters)
    await page.click('[data-testid="agent"]')
    await page.locator('[data-testid="confirm"]').waitFor({ timeout: 15000 })
    out.confirmText = await page.locator('[data-testid="confirm"]').textContent()
    await page.screenshot({ path: `/tmp/dogfood/P4/shots/60-agent-confirm-${lang}.png` })
    const n = (await serverLog(page)).length
    await page.click('[data-testid="confirm-ok"]')
    await page.waitForFunction(() => window.__agentResults.some((r) => r.name === 'customers_set_cells'), null, { timeout: 20000 })
    await sleep(300)
    out.results = await page.evaluate(() => window.__agentResults.map((r) => ({ name: r.name, out: JSON.stringify(r.output).slice(0, 4000) })))
    out.writes = (await serverLog(page)).slice(n).filter((e) => e.type === 'updateRows').map((e) => JSON.stringify(e.rows))
    out.stateAfter = await page.evaluate(() => (({ filters, sort }) => ({ filters, sort }))(window.__grid.current.getState()))
    // 書いた後に Ctrl+Z
    const first = await page.evaluate(() => document.querySelector('.ssg-body-row[data-row-key] [data-ssg-col-key="note"]')?.closest('.ssg-body-row')?.getAttribute('data-row-key'))
    await page.locator('.ssg-body-row[data-row-key] [data-ssg-col-key="code"]').first().click()
    await page.keyboard.press('Control+z')
    await sleep(800)
    out.afterUndo = { first, note: await page.evaluate((k) => window.__customers[Number(k) - 1]?.note, first), updates: (await serverLog(page)).slice(n).filter((e) => e.type === 'updateRows').length }
    await page.screenshot({ path: `/tmp/dogfood/P4/shots/61-agent-done-${lang}.png` })
    out.agentLogs = await page.locator('[data-testid="agent-logs"] li').allTextContents()
  } catch (e) { out.error = String(e.stack || e) }
  out.console = consoleMsgs.filter((m) => !m.includes('[vite]') && !m.includes('React DevTools') && !m.includes('find の replace'))
  console.log(JSON.stringify(out, null, 1))
  await browser.close()
})()
