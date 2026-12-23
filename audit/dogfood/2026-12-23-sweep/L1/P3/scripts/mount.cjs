// マウントとアンマウントを N 回。外した状態で GC 後のヒープ・ノード・リスナーを記録する
// node mount.cjs <url> <label> <times>
const { open, metrics, heap, settle, openColumnMenu } = require('./lib.cjs')
async function winListeners(cdp) {
  const out = {}
  for (const expr of ['window', 'document']) {
    const { result } = await cdp.send('Runtime.evaluate', { expression: expr })
    const { listeners } = await cdp.send('DOMDebugger.getEventListeners', { objectId: result.objectId })
    out[expr] = listeners.filter((l) => !/playwright/.test(l.type)).length
    await cdp.send('Runtime.releaseObject', { objectId: result.objectId })
  }
  return out
}
;(async () => {
  const [url, label, timesArg] = process.argv.slice(2)
  const times = Number(timesArg || 30)
  const { browser, page, cdp, consoleLog } = await open(url, { width: 1400, height: 900 })
  await page.goto(url)
  const cell = page.locator('.ssg-body-cell[data-ssg-col-key="temp"]').nth(3)
  await cell.waitFor({ timeout: 180000 })
  await settle(page, 5); await page.waitForTimeout(1000)
  const toggle = page.locator('button:has-text("表を外す"), button:has-text("表を付ける")')
  const snap = async (i, state) => {
    const h = await heap(cdp); const m = await metrics(cdp); const l = await winListeners(cdp)
    return { i, state, heapMB: +(h / 1e6).toFixed(1), nodes: m.Nodes, jsListeners: m.JSEventListeners, win: l.window, doc: l.document, roots: await page.locator('.ssg-root').count(), portals: await page.locator('body > div:not(#root)').count() }
  }
  const rows = []
  rows.push(await snap(0, 'mounted'))
  const t0 = Date.now(); let mountMs = []
  for (let i = 1; i <= times; i++) {
    // 少し触る(スクロール・クリック・列メニュー・Ctrl+F)
    const b = await cell.boundingBox()
    await page.mouse.click(b.x + 10, b.y + 5)
    await page.mouse.wheel(0, 600); await page.waitForTimeout(80); await page.mouse.wheel(300, 0); await page.waitForTimeout(80)
    if (i % 3 === 0) { await openColumnMenu(page, 'humidity'); await page.keyboard.press('Escape') }
    if (i % 3 === 1) { await page.mouse.click(b.x + 10, b.y + 5); await page.keyboard.press('Control+f'); await page.keyboard.type('S-1'); await page.waitForTimeout(200); await page.keyboard.press('Escape') }
    await toggle.click() // 外す
    await page.locator('.ssg-root').first().waitFor({ state: 'detached' })
    await page.waitForTimeout(300)
    if (i === 1 || i % 5 === 0) rows.push(await snap(i, 'unmounted'))
    const s = Date.now()
    await toggle.click() // 付ける
    await cell.waitFor()
    mountMs.push(Date.now() - s)
    await settle(page, 2)
  }
  rows.push(await snap(times, 'mounted'))
  await toggle.click(); await page.waitForTimeout(500)
  rows.push(await snap(times, 'unmounted(final)'))
  for (const r of rows) console.log(label, JSON.stringify(r))
  mountMs.sort((a, b) => a - b)
  console.log(label, JSON.stringify({ mountMsMedian: mountMs[Math.floor(mountMs.length / 2)], mountMsMax: mountMs[mountMs.length - 1], totalSec: (Date.now() - t0) / 1000, console: consoleLog.filter((l) => !/DevTools/.test(l)).slice(0, 20) }))
  await browser.close()
})().catch((e) => { console.error('MOUNT FAIL', e); process.exit(1) })
