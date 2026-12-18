// 機能の読み込みに失敗したとき: console.error・その機能なしで描く・読み直し
import { open, sleep, interesting, appLog, waitForGrid, step, markRoot, rootSame, cell } from './lib.mjs'
let block = true
let requests = 0
const { browser, page, consoleMessages } = await open({
  routes: async (p) =>
    p.route(/\/pagination-[A-Za-z0-9_-]+\.js/, async (r) => {
      requests += 1
      if (block) await r.abort('failed')
      else await r.continue()
    }),
})
const out = { entry: null }
const info = () =>
  page.evaluate(() => ({
    pager: !!document.querySelector('[data-testid=t2] .ssg-pager'),
    loading: document.querySelector('[data-testid=t2] .ssg-root')?.classList.contains('ssg-root--loading') ?? null,
    inert: !!document.querySelector('[data-testid=t2] [inert]'),
    ref: window.__app.t2() !== null,
    cells: document.querySelectorAll('[data-testid=t2] [role=gridcell]').length,
  }))
try {
  await waitForGrid(page, 't2')
  out.entry = await page.evaluate(() => window.__app.entry)
  // A. 表ができた後に足して失敗
  step.name = 'A-add-fail'
  await page.evaluate(() => window.__app.setT2({ pagination: true }))
  await sleep(1500)
  out.A = { ...(await info()), requests }
  // 同じ表で外して付け直す(prop だけ)
  step.name = 'A-retoggle-blocked'
  await page.evaluate(() => window.__app.setT2({ pagination: false }))
  await sleep(300)
  await page.evaluate(() => window.__app.setT2({ pagination: true }))
  await sleep(1000)
  out.A_retoggleBlocked = { ...(await info()), requests }
  // 通すようにして、同じ表で付け直す
  block = false
  step.name = 'A-retoggle-unblocked'
  await page.evaluate(() => window.__app.setT2({ pagination: false }))
  await sleep(300)
  await page.evaluate(() => window.__app.setT2({ pagination: true }))
  await sleep(1500)
  out.A_retoggleUnblocked = { ...(await info()), requests }
  // 表を外して付け直す
  step.name = 'A-remount'
  await page.evaluate(() => window.__app.setT2({ mounted: false }))
  await sleep(300)
  await page.evaluate(() => window.__app.setT2({ mounted: true }))
  await sleep(2000)
  out.A_remount = { ...(await info()), requests }
  // preloadGridFeatures で読み直せるか
  step.name = 'A-preload'
  out.A_preload = await page.evaluate(() => window.__app.preload(['pagination']).then(() => 'resolved', (e) => 'rejected: ' + String(e).slice(0, 120)))
  out.A_preloadRequests = requests
  // 表を外して付け直す(preload の後)
  await page.evaluate(() => window.__app.setT2({ mounted: false }))
  await sleep(300)
  await page.evaluate(() => window.__app.setT2({ mounted: true }))
  await sleep(2000)
  out.A_remount2 = { ...(await info()), requests }
} catch (error) {
  out.error = String(error).slice(0, 500)
}
out.console = interesting(consoleMessages).map((m) => ({ step: m.step, type: m.type, text: m.text.slice(0, 220) }))
console.log(JSON.stringify(out, null, 1))
await browser.close()