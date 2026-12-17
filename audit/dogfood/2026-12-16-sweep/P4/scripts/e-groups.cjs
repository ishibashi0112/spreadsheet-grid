const { open, sleep, waitLoaded, serverLog, cellBox } = require('./lib.cjs')
;(async () => {
  const { browser, page, consoleMsgs } = await open()
  const out = {}
  const cols = () => page.evaluate(() => [...new Set([...document.querySelectorAll('[role="columnheader"][data-ssg-col-key]')].map((e) => e.getAttribute('data-ssg-col-key')))].join(','))
  try {
    await waitLoaded(page)
    await sleep(300)
    out.before = await cols()
    const n0 = (await serverLog(page)).length
    // アクティブセルを creditLimit に
    const b = await cellBox(page, 2, 'creditLimit')
    await page.mouse.click(b.x + 20, b.y + b.height / 2)
    out.activeBefore = await page.evaluate(() => document.querySelector('.ssg-bar--bottom').textContent)
    const toggles = await page.evaluate(() => [...document.querySelectorAll('.ssg-col-group-cell button')].map((x) => x.getAttribute('aria-label')))
    out.toggles = toggles
    await page.locator('.ssg-col-group-cell button').nth(1).click(); await sleep(400)
    out.afterMoney = await cols()
    out.closed = await page.evaluate(() => window.__grid.current.getState().closedColumnGroups)
    out.activeAfter = await page.evaluate(() => document.querySelector('.ssg-bar--bottom').textContent)
    out.fetches = (await serverLog(page)).slice(n0).length
    await page.screenshot({ path: '/tmp/dogfood/P4/shots/90-groups.png' })
    await page.locator('.ssg-col-group-cell button').nth(1).click(); await sleep(400)
    out.reopened = await cols()
    out.activeReopen = await page.evaluate(() => document.querySelector('.ssg-bar--bottom').textContent)
  } catch (e) { out.error = String(e.stack || e) }
  out.console = consoleMsgs.filter((m) => !m.includes('[vite]') && !m.includes('React DevTools') && !m.includes('find の replace'))
  console.log(JSON.stringify(out, null, 1))
  await browser.close()
})()
