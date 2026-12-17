const { open, sleep, waitLoaded, serverLog, cellBox } = require('./lib.cjs')
const scenario = process.argv[2] || 'A'
async function editCell(page, rowKey, colKey, text) {
  const b = await cellBox(page, rowKey, colKey)
  await page.mouse.click(b.x + 20, b.y + b.height / 2)
  await sleep(100)
  await page.keyboard.type(text)
  await sleep(100)
  await page.keyboard.press('Enter')
}
async function clickHeader(page, key) {
  const h = page.locator(`[role="columnheader"][data-ssg-col-key="${key}"]`).first()
  const b = await h.boundingBox()
  await page.keyboard.down("Shift"); await page.mouse.click(b.x + 30, b.y + b.height / 2); await page.keyboard.up("Shift")
}
const cellText = (page, rowKey, colKey) => page.evaluate(([r, c]) => document.querySelector(`.ssg-body-row[data-row-key="${r}"] [data-ssg-col-key="${c}"]`)?.textContent ?? null, [rowKey, colKey])
;(async () => {
  const { browser, page, consoleMsgs } = await open()
  const out = { scenario }
  const t0 = Date.now()
  const snap = async (label) => {
    out[label] = await page.evaluate(() => ({
      t: performance.now() | 0,
      refetching: !!document.querySelector('.ssg-root--refetching'),
      counts: window.__grid.current.getRowCounts(),
      sort: window.__grid.current.getState().sort,
      r1name: document.querySelector('.ssg-body-row[data-row-key="1"] [data-ssg-col-key="name"]')?.textContent ?? null,
      firstKeys: [...document.querySelectorAll('.ssg-body-row[data-row-key]')].slice(0, 3).map((e) => e.getAttribute('data-row-key')),
      saveMarks: [...document.querySelectorAll('[class*="save"]')].map((e) => e.className).slice(0, 6),
      bars: [...document.querySelectorAll('[role="alert"], [class*="error-bar"], [class*="save-error"], .ssg-status-bar, [class*="bar--"]')].map((e) => e.className + ':' + e.textContent.slice(0, 80)).slice(0, 6),
      logs: [...document.querySelectorAll('[data-testid="logs"] li')].map((e) => e.textContent),
    }))
  }
  try {
    await waitLoaded(page)
    await sleep(500)
    const logLen0 = (await serverLog(page)).length
    if (scenario === 'A') {
      // 保存の待ちの間に並べ替え(保存は成功、2.5 秒)
      await page.evaluate(() => { window.__serverConfig.saveDelay = [2500, 2500] })
      await editCell(page, 1, 'name', 'ZZZ保存中')
      await sleep(150)
      await snap('afterEdit')
      await clickHeader(page, 'name')
      await sleep(300)
      await snap('afterSortClick')
      await sleep(3500)
      await waitLoaded(page, 20000)
      await sleep(500)
      await snap('end')
      out.db1 = await page.evaluate(() => window.__customers[0].name)
    } else if (scenario === 'B') {
      // 保存の失敗と巻き戻し
      await page.click('[data-testid="fail-saves"]')
      await page.evaluate(() => { window.__serverConfig.saveDelay = [800, 800] })
      await editCell(page, 1, 'name', 'Fail名前')
      await sleep(150)
      await snap('afterEdit')
      await sleep(1500)
      await snap('afterFail')
      out.state = await page.evaluate(() => window.__grid.current.getState())
      await page.screenshot({ path: '/tmp/dogfood/P4/shots/12-save-fail.png' })
    } else if (scenario === 'C') {
      // 保存の失敗(待ちの間に並べ替え)
      await page.click('[data-testid="fail-saves"]')
      await page.evaluate(() => { window.__serverConfig.saveDelay = [2000, 2000] })
      await editCell(page, 1, 'name', 'FailC名前')
      await sleep(150)
      await clickHeader(page, 'name')
      await sleep(300)
      await snap('afterSortClick')
      await sleep(4000)
      await waitLoaded(page, 20000)
      await clickHeader(page, 'name') // 2 回目で降順 → 3 回目で解除?
      await sleep(100)
      await clickHeader(page, 'name')
      await sleep(3000)
      await waitLoaded(page, 20000)
      await snap('end')
      await page.screenshot({ path: '/tmp/dogfood/P4/shots/13-save-fail-sort.png' })
    } else if (scenario === 'C2') {
      await page.click('[data-testid="fail-saves"]')
      await page.evaluate(() => { window.__serverConfig.saveDelay = [2000, 2000]; window.__serverConfig.minDelay = 1500; window.__serverConfig.maxDelay = 1500 })
      await editCell(page, 1, 'name', 'FailC2名前')
      await sleep(150)
      await clickHeader(page, 'name')
      await sleep(2300)
      await snap('afterFailDuringWait')
      await page.screenshot({ path: '/tmp/dogfood/P4/shots/13b-fail-during-wait.png' })
      await sleep(2000)
      await snap('afterRefetch')
      await page.screenshot({ path: '/tmp/dogfood/P4/shots/13c-after-refetch.png' })
    } else if (scenario === 'D') {
      // 同じ行を続けて書く(1 つ目の保存の待ちの間)
      await page.evaluate(() => { window.__serverConfig.saveDelay = [1500, 1500] })
      await editCell(page, 1, 'name', 'A1回目')
      await sleep(300)
      await editCell(page, 1, 'city', 'B2回目市')
      await sleep(300)
      await editCell(page, 1, 'name', 'C3回目')
      await sleep(4000)
      await snap('end')
      out.db1 = await page.evaluate(() => ({ name: window.__customers[0].name, city: window.__customers[0].city }))
      await page.click('[data-testid="refresh"]')
      await sleep(3000)
      await waitLoaded(page)
      await snap('afterRefresh')
    } else if (scenario === 'E') {
      // 失敗の巻き戻し: 1 つ目が失敗、2 つ目(別の列)は成功の間に
      await page.evaluate(() => { window.__serverConfig.saveDelay = [1500, 1500] })
      await page.click('[data-testid="fail-saves"]')
      await editCell(page, 1, 'name', 'FailE名')
      await sleep(200)
      await page.click('[data-testid="fail-saves"]')
      await editCell(page, 1, 'city', 'OkE市')
      await sleep(3500)
      await snap('end')
      out.r1city = await cellText(page, 1, 'city')
      out.db1 = await page.evaluate(() => ({ name: window.__customers[0].name, city: window.__customers[0].city }))
      out.exp = await page.evaluate(() => window.__grid.current.getExportData({ rows: { start: 0, count: 1 }, includeRowKeys: true }).rows[0].slice(0, 4))
      await page.screenshot({ path: '/tmp/dogfood/P4/shots/14-save-mixed.png' })
    }
    const log = (await serverLog(page)).slice(logLen0)
    out.log = log.map((e) => `${(e.at | 0)} ${e.type} ${e.startIndex ?? ''}-${e.endIndex ?? ''} ${e.result ?? 'pending'} ${e.rows ? JSON.stringify(e.rows) : ''} ${e.query?.sort ? JSON.stringify(e.query.sort) : ''}`)
  } catch (e) { out.error = String(e.stack || e) }
  out.console = consoleMsgs.filter((m) => !m.includes('[vite]') && !m.includes('React DevTools') && !m.includes('find の replace'))
  console.log(JSON.stringify(out, null, 1))
  await browser.close()
})()
