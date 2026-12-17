// 編集の履歴が多いときのメモリと、ライブ更新(applyRows undoable:false)との組み合わせ
const { open, heap, metrics, settle } = require('./lib.cjs')
;(async () => {
  const [url, label, editsArg] = process.argv.slice(2)
  const edits = Number(editsArg || 30)
  const { browser, page, cdp, consoleLog } = await open(url, { width: 1400, height: 900 })
  await page.addInitScript(() => { window.__lt = []; new PerformanceObserver((l) => { for (const e of l.getEntries()) window.__lt.push(e.duration) }).observe({ type: 'longtask', buffered: true }) })
  await page.goto(url)
  const cellOf = (key, n) => page.locator(`[role=row]:not(.ssg-pinned-row):not(.ssg-total-row) .ssg-body-cell[data-ssg-col-key="${key}"]`).nth(n)
  await cellOf('temp', 3).waitFor({ timeout: 180000 }); await settle(page, 5); await page.waitForTimeout(1000)
  const col = async (key) => { const v = []; for (let i = 0; i < 15; i++) v.push(await cellOf(key, i).innerText()); return v }
  const hum0 = await col('humidity'); const temp0 = await col('temp')
  const r = { label }
  r.heap0 = +((await heap(cdp)) / 1e6).toFixed(1)
  const t0 = Date.now()
  for (let k = 0; k < edits; k++) {
    const c = await cellOf('humidity', k % 15).boundingBox(); await page.mouse.click(c.x + 5, c.y + 5)
    await page.keyboard.type(String(10 + k)); await page.keyboard.press('Enter'); await settle(page, 2)
  }
  r.editsSec = (Date.now() - t0) / 1000
  r.heap1 = +((await heap(cdp)) / 1e6).toFixed(1)
  const lc = async (sec) => {
    await page.evaluate(() => { window.__lt = [] }); const m0 = await metrics(cdp); const w = Date.now()
    await page.waitForTimeout(sec * 1000)
    const m1 = await metrics(cdp); const lt = await page.evaluate(() => window.__lt)
    return { busyPct: +(((m1.TaskDuration - m0.TaskDuration) / ((Date.now() - w) / 1000)) * 100).toFixed(1), longtaskMax: Math.round(Math.max(0, ...lt)) }
  }
  await page.locator('label:has-text("ライブ更新") input').check(); await page.waitForTimeout(2000)
  r.liveWithHistory = await lc(10)
  await page.locator('label:has-text("ライブ更新") input').uncheck(); await page.waitForTimeout(1500)
  r.heap2 = +((await heap(cdp)) / 1e6).toFixed(1)
  const temp1 = await col('temp')
  for (let k = 0; k < edits; k++) { await page.locator('button:has-text("元に戻す")').click(); await settle(page, 2) }
  await page.waitForTimeout(800)
  const hum2 = await col('humidity'); const temp2 = await col('temp')
  r.humidityRestored = hum2.every((v, i) => v === hum0[i]); r.humMismatch = hum2.map((v, i) => (v === hum0[i] ? null : `${i}:${hum0[i]}->${v}`)).filter(Boolean).slice(0, 5)
  r.tempKeptLive = temp2.every((v, i) => v === temp1[i]); r.tempChangedByLive = temp1.filter((v, i) => v !== temp0[i]).length
  r.undoDisabledAfter = await page.locator('button:has-text("元に戻す")').isDisabled()
  r.heap3 = +((await heap(cdp)) / 1e6).toFixed(1)
  r.console = consoleLog.filter((l) => !/DevTools/.test(l)).slice(0, 5)
  console.log(JSON.stringify(r))
  await browser.close()
})().catch((e) => { console.error('HIST FAIL', e.message); process.exit(1) })
