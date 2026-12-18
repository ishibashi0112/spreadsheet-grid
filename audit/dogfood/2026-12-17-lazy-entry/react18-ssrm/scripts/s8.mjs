// preloadGridFeatures と print()
import { open, sleep, interesting, waitForGrid, step } from './lib.mjs'
const reqs = []
const { browser, page, consoleMessages } = await open()
page.on('request', (r) => { const u = r.url(); const m = u.match(/\/([A-Za-z]+)-[A-Za-z0-9_-]+\.js/); if (m) reqs.push(m[1]) })
await page.goto('http://localhost:4304/?not1')
const out = {}
try {
  await waitForGrid(page, 't2')
  out.entry = await page.evaluate(() => window.__app.entry)
  step.name = 'preload'
  await page.evaluate(() => window.__app.setT2({ mounted: false }))
  await sleep(300)
  reqs.length = 0
  out.preloadFiltering = await page.evaluate(() => window.__app.preload(['filtering']).then(() => 'resolved', (e) => 'rejected ' + e))
  out.reqsAfterFiltering = [...reqs]
  out.preloadSome = await page.evaluate(() => window.__app.preload(['pagination', 'fillHandle', 'rowDrag']).then(() => 'resolved', (e) => 'rejected ' + e))
  out.reqsAfterSome = [...reqs]
  // 付けた直後(同じタスク)に骨組みか
  out.mountFrames = await page.evaluate(async () => {
    window.__app.setT2({ mounted: true, pagination: true, fillHandle: true, rowDrag: true })
    const frames = []
    for (let i = 0; i < 4; i++) {
      await new Promise((r) => requestAnimationFrame(r))
      frames.push({ inert: !!document.querySelector('[data-testid=t2] [inert]'), cells: document.querySelectorAll('[data-testid=t2] [role=gridcell]').length, ref: window.__app.t2() !== null })
    }
    return frames
  })
  // 全部
  reqs.length = 0
  out.preloadAll = await page.evaluate(() => window.__app.preload().then(() => 'resolved', (e) => 'rejected ' + e))
  out.reqsAll = reqs.length
  // print(): 呼んだときに印刷の機能を読む
  step.name = 'print'
  reqs.length = 0
  page.on('dialog', (d) => d.dismiss())
  out.print = await page.evaluate(() =>
    Promise.race([
      window.__app.t2().print({ scope: 'view' }).then((r) => JSON.stringify(r)),
      new Promise((r) => setTimeout(() => r('timeout 15s'), 15000)),
    ]),
  )
  out.reqsPrint = [...reqs]
} catch (e) {
  out.error = String(e).slice(0, 400)
}
out.console = interesting(consoleMessages).map((m) => ({ step: m.step, type: m.type, text: m.text.slice(0, 220) }))
console.log(JSON.stringify(out, null, 1))
await browser.close()
