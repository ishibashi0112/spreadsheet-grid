// 最初の読み込み: 骨組み・その間の操作・ref の届く時期・getRows が呼ばれる時期
import { open, sleep, interesting, appLog, waitForGrid, step } from './lib.mjs'

const DELAY = Number(process.argv[2] ?? 3000)
const t0 = Date.now()
const { browser, page, consoleMessages } = await open({
  routes: async (p) => {
    if (DELAY > 0)
      await p.route(/\/serverSide-[A-Za-z0-9_-]+\.js/, async (route) => {
        await sleep(DELAY)
        await route.continue()
      })
  },
})
const out = { entry: null }
try {
  await page.waitForFunction(() => window.__app !== undefined)
  out.entry = await page.evaluate(() => window.__app.entry)
  step.name = 'skeleton'
  await sleep(300)
  out.skeleton = await page.evaluate(() => {
    const box = document.querySelector('[data-testid=t1]')
    const root = box.querySelector('.ssg-root')
    return {
      inert: !!box.querySelector('[inert]'),
      loadingClass: root?.classList.contains('ssg-root--loading') ?? null,
      cells: root?.querySelectorAll('[role=gridcell]').length ?? 0,
      skeletonRows: root?.querySelectorAll('[class*=skeleton]').length ?? 0,
      ref: window.__app.t1() !== null,
      getRowsCalls: window.__app.stats.getRows,
      ariaBusy: root?.querySelector('[role=grid]')?.getAttribute('aria-busy') ?? null,
      text: root?.textContent.slice(0, 120),
    }
  })
  // 骨組みの上で操作してみる
  const box = await page.locator('[data-testid=t1]').boundingBox()
  await page.mouse.click(box.x + 200, box.y + 120)
  await page.keyboard.type('abc')
  await page.keyboard.press('Control+a')
  await page.mouse.wheel(0, 400)
  await sleep(200)
  out.afterInteract = await page.evaluate(() => ({
    focusInT1: !!document.activeElement?.closest('[data-testid=t1]'),
    active: document.activeElement?.tagName,
    getRowsCalls: window.__app.stats.getRows,
  }))
  // 骨組みのグローバルフィルターに打てるか
  const gf = page.locator('[data-testid=t1] input').first()
  out.globalFilterInputCount = await page.locator('[data-testid=t1] input').count()
  if (out.globalFilterInputCount > 0) {
    out.globalFilterEditable = await gf.isEditable({ timeout: 500 }).catch((e) => 'err:' + String(e).slice(0, 80))
  }
  await waitForGrid(page, 't1', DELAY + 20000)
  out.gridShownAtMs = Date.now() - t0
  await sleep(1500)
  out.afterLoad = await page.evaluate(() => ({
    ref: window.__app.t1() !== null,
    getRowsCalls: window.__app.stats.getRows,
    scrollTop: window.__app.t1()?.getScrollPosition().top,
    active: window.__app.t1()?.getActiveCell(),
    firstCell: document.querySelector('[data-testid=t1] [role=row][data-row-index="0"] [data-ssg-col-key="code"]')?.textContent,
  }))
  out.refLog = (await appLog(page)).filter((l) => l.includes(' ref '))
} catch (error) {
  out.error = String(error).slice(0, 400)
}
out.console = interesting(consoleMessages).map((m) => ({ step: m.step, type: m.type, text: m.text.slice(0, 260) }))
console.log(JSON.stringify(out, null, 1))
await page.screenshot({ path: `/tmp/dogfood-lazy/shots/s1-${out.entry}.png` })
await browser.close()