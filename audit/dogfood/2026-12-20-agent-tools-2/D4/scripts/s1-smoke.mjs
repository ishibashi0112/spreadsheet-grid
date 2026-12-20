// 起動・ハンドル前の呼び出し・getCapabilities・道具の一覧・get_view
import { open, waitHandle, call, short } from './lib.mjs'
const path = process.argv[2] ?? '/'
const { browser, page, consoleMessages } = await open(path)
const t0 = Date.now()
await waitHandle(page)
console.log('handle after', Date.now() - t0, 'ms')
await page.waitForTimeout(1500)
const info = await page.evaluate(() => ({
  entry: window.__app.entry,
  early: window.__app.earlyCalls,
  capsAtAttach: window.__app.capabilitiesAtAttach,
  caps: window.__app.grid().getCapabilities(),
  log: window.__app.log.filter((e) => e.type !== 'tool'),
  defs: window.agentTools.definitions.map((d) => d.name),
}))
console.log(short(info, 6000))
const gv = await call(page, 'orders_get_view', {})
console.log('get_view', gv.ms, 'ms', JSON.stringify(gv.out, null, 1).slice(0, 6000))
await page.screenshot({ path: `/tmp/dogfood/D4-shots/s1-${info.entry}.png` })
console.log('console', short(consoleMessages, 4000))
await browser.close()