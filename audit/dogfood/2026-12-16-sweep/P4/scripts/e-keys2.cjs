const { open, sleep, waitLoaded, serverLog, cellBox } = require('./lib.cjs')
;(async () => {
  const { browser, page, consoleMsgs } = await open()
  const out = {}
  const click = async (r, c, mods = []) => {
    const b = await cellBox(page, r, c)
    for (const m of mods) await page.keyboard.down(m)
    await page.mouse.click(b.x + 20, b.y + b.height / 2)
    for (const m of mods) await page.keyboard.up(m)
    await sleep(80)
  }
  const text = (r, c) => page.evaluate(([r, c]) => document.querySelector(`.ssg-body-row[data-row-key="${r}"] [data-ssg-col-key="${c}"]`)?.textContent ?? null, [r, c])
  const bottom = () => page.evaluate(() => document.querySelector('.ssg-bar--bottom')?.textContent)
  const newLog = async (n) => (await serverLog(page)).slice(n).filter((e) => e.type === 'updateRows').map((e) => JSON.stringify(e.rows))
  try {
    await waitLoaded(page)
    await sleep(500)
    await page.evaluate(() => {
      window.__evs = []
      for (const t of ['copy', 'cut', 'paste']) document.addEventListener(t, (e) => window.__evs.push(t + ':' + (e.clipboardData?.getData('text/plain') ?? '').slice(0, 30)), true)
    })
    await page.evaluate(() => { window.__serverConfig.saveDelay = [200, 200] })
    let n = (await serverLog(page)).length
    await click(1, 'city'); await click(3, 'city', ['Shift']); await click(5, 'status', ['Control'])
    out.multiBar = await bottom()
    out.ranges = await page.evaluate(() => window.__grid.current.getSelectionRanges().length)
    out.active = await page.evaluate(() => document.activeElement?.className)
    await page.keyboard.press('Delete')
    await sleep(600)
    out.del = { log: await newLog(n), city1: await text(1, 'city'), city3: await text(3, 'city'), status5: await text(5, 'status') }
    n = (await serverLog(page)).length
    await click(2, 'name'); await page.keyboard.press('Control+c'); await sleep(200)
    out.clip = await page.evaluate(() => navigator.clipboard.readText().catch((e) => 'ERR ' + e))
    await click(10, 'name'); await page.keyboard.press('Control+v'); await sleep(600)
    out.paste = { evs: await page.evaluate(() => window.__evs), log: await newLog(n), r10: await text(10, 'name') }
    await page.screenshot({ path: '/tmp/dogfood/P4/shots/32-paste.png' })
  } catch (e) { out.error = String(e.stack || e) }
  out.console = consoleMsgs.filter((m) => !m.includes('[vite]') && !m.includes('React DevTools') && !m.includes('find の replace'))
  console.log(JSON.stringify(out, null, 1))
  await browser.close()
})()
