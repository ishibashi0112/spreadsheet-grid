const { open, sleep, waitLoaded, serverLog } = require('./lib.cjs')
;(async () => {
  const { browser, page, consoleMsgs } = await open()
  const out = {}
  const panelInfo = () => page.evaluate(() => {
    const p = document.querySelector('.ssg-tool-panel, [role="dialog"]')
    return { selects: [...p.querySelectorAll('select')].map((s) => ({ label: s.getAttribute('aria-label'), value: s.value, opts: [...s.options].map((o) => o.value + '=' + o.textContent).slice(0, 15) })), inputs: [...p.querySelectorAll('input')].map((i) => ({ label: i.getAttribute('aria-label'), ph: i.placeholder, type: i.type })), buttons: [...p.querySelectorAll('button')].map((b) => b.textContent.trim() || b.getAttribute('aria-label')).filter(Boolean) }
  })
  try {
    await waitLoaded(page)
    await sleep(300)
    await page.click('[data-testid="adv"]'); await sleep(800)
    await page.getByRole('button', { name: '+ 条件' }).click(); await sleep(300)
    out.p1 = await panelInfo()
    const panel = page.locator('.ssg-tool-panel, [role="dialog"]').first()
    const n0 = (await serverLog(page)).length
    await panel.locator('select[aria-label="列"]').nth(0).selectOption('annualSales'); await sleep(200)
    out.ops = await panel.locator('select[aria-label="条件"]').nth(0).evaluate((s) => [...s.options].map((o) => o.value))
    await panel.locator('select[aria-label="条件"]').nth(0).selectOption('>=').catch(async (e) => { out.selErr = String(e) })
    await sleep(100)
    const v = panel.locator('input[aria-label="値"]').nth(0)
    await v.click(); await page.keyboard.type('300,000,000')
    await page.keyboard.press('Enter'); await sleep(1500)
    out.afterEnter = { state: await page.evaluate(() => window.__grid.current.getState().filters.advancedFilter), chip: await page.evaluate(() => [...document.querySelectorAll('.ssg-filter-chip, [class*="chip"]')].map((e) => e.textContent).filter((t) => t.includes('詳細')).slice(0, 2)) }
    await page.getByRole('button', { name: '+ 条件' }).click(); await sleep(300)
    await panel.locator('select[aria-label="列"]').nth(1).selectOption('note'); await sleep(200)
    await panel.locator('select[aria-label="条件"]').nth(1).selectOption('notContains'); await sleep(100)
    const v2 = panel.locator('input[aria-label="値"]').nth(1)
    await v2.click(); await page.keyboard.insertText('フォロー')
    await sleep(200)
    out.draftNote = await page.evaluate(() => document.querySelector('.ssg-tool-panel, [role="dialog"]').textContent.slice(-120))
    await page.getByRole('button', { name: '適用' }).click(); await sleep(2500)
    await waitLoaded(page)
    out.state2 = await page.evaluate(() => window.__grid.current.getState().filters.advancedFilter)
    out.queries = (await serverLog(page)).slice(n0).filter((e) => e.type === 'getRows').map((e) => JSON.stringify(e.query.advancedFilter) + ' total=' + e.total)
    out.expected = await page.evaluate(() => window.__customers.filter((c) => c.annualSales !== null && c.annualSales >= 300000000 && !c.note.includes('フォロー')).length)
    out.counts = await page.evaluate(() => window.__grid.current.getRowCounts())
    await page.screenshot({ path: '/tmp/dogfood/P4/shots/80-adv-ui.png' })
  } catch (e) { out.error = String(e.stack || e) }
  out.console = consoleMsgs.filter((m) => !m.includes('[vite]') && !m.includes('React DevTools') && !m.includes('find の replace'))
  console.log(JSON.stringify(out, null, 1))
  await browser.close()
})()
