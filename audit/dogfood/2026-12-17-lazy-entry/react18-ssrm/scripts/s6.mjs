// 表 2 の dataSource を後から付け外しする(クライアント ↔ サーバー)
import { open, sleep, interesting, appLog, waitForGrid, step, markRoot, rootSame, cell } from './lib.mjs'
const useKey = process.argv[2] === 'key'
const DELAY = Number(process.argv[3] ?? 2000)
process.env.APP_URL = 'http://localhost:4304/?not1'
const { open: open2 } = await import('./lib.mjs')
const { browser, page, consoleMessages } = await open({
  routes: async (p) => p.route(/\/serverSide-[A-Za-z0-9_-]+\.js/, async (r) => { await sleep(DELAY); await r.continue() }),
})
await page.goto('http://localhost:4304/?not1')
const out = { entry: null, useKey }
const stats = () => page.evaluate(() => ({ getRows: window.__app.stats.getRows, updateRows: window.__app.stats.updateRows }))
const txt = (row, key) => page.evaluate(([row, key]) => document.querySelector(`[data-testid=t2] [role=row][data-row-index="${row}"] [data-ssg-col-key="${key}"]`)?.textContent ?? null, [row, key])
try {
  await waitForGrid(page, 't2')
  out.entry = await page.evaluate(() => window.__app.entry)
  if (useKey) await page.evaluate(() => window.__app.setT2({ keyOnServerSwitch: true }))
  await sleep(300)
  await (await cell(page, 't2', 0, 'name')).click()
  await page.keyboard.type('CLIENT-EDIT'); await page.keyboard.press('Enter'); await sleep(300)
  await markRoot(page, 't2')
  // クライアント → サーバー
  step.name = 'toServer'
  const s0 = await stats()
  await page.evaluate(() => window.__app.setT2({ server: true }))
  await sleep(300)
  out.toServer_during = await page.evaluate(() => ({
    inert: !!document.querySelector('[data-testid=t2] [inert]'),
    loading: document.querySelector('[data-testid=t2] .ssg-root')?.classList.contains('ssg-root--loading'),
    ref: window.__app.t2() !== null,
    cells: document.querySelectorAll('[data-testid=t2] [role=gridcell]').length,
  }))
  await sleep(DELAY + 2500)
  out.toServer_after = {
    rootSame: (await rootSame(page, 't2')).same,
    getRows: (await stats()).getRows - s0.getRows,
    row0: await txt(0, 'name'),
    counts: await page.evaluate(() => window.__app.t2()?.getRowCounts()),
    ref: await page.evaluate(() => window.__app.t2() !== null),
  }
  // サーバーで編集 → updateRows
  step.name = 'serverEdit'
  await (await cell(page, 't2', 1, 'name')).click()
  await page.keyboard.type('SERVER-EDIT'); await page.keyboard.press('Enter'); await sleep(1500)
  out.serverEdit = { updateRows: (await stats()).updateRows - s0.updateRows, row1: await txt(1, 'name'), clientRows1: await page.evaluate(() => window.__app.rows2()[1].name) }
  // 元に戻す(SSRM では無効のはず)
  await page.keyboard.press('Control+z'); await sleep(300)
  out.serverUndo = await txt(1, 'name')
  // サーバー → クライアント
  step.name = 'toClient'
  await markRoot(page, 't2')
  await page.evaluate(() => window.__app.setT2({ server: false }))
  await sleep(1500)
  out.toClient = {
    rootSame: (await rootSame(page, 't2')).same,
    row0: await txt(0, 'name'),
    row1: await txt(1, 'name'),
    counts: await page.evaluate(() => window.__app.t2()?.getRowCounts()),
  }
  await (await cell(page, 't2', 2, 'name')).click()
  await page.keyboard.type('CLIENT-AGAIN'); await page.keyboard.press('Enter'); await sleep(300)
  out.clientEdit = await page.evaluate(() => window.__app.rows2()[2].name)
  await page.keyboard.press('Control+z'); await sleep(300)
  out.clientUndo = await page.evaluate(() => [window.__app.rows2()[0].name, window.__app.rows2()[2].name])
  // もう一度サーバーへ(機能は読み込み済み)
  step.name = 'toServer2'
  await page.evaluate(() => window.__app.setT2({ server: true }))
  await sleep(1500)
  out.toServer2 = { row0: await txt(0, 'name'), counts: await page.evaluate(() => window.__app.t2()?.getRowCounts()) }
  await page.screenshot({ path: `/tmp/dogfood-lazy/shots/s6-${out.entry}-${useKey ? 'key' : 'nokey'}.png` })
} catch (error) {
  out.error = String(error).slice(0, 500)
  await page.screenshot({ path: `/tmp/dogfood-lazy/shots/s6-error.png` })
}
out.log = (await appLog(page)).slice(-10)
out.console = interesting(consoleMessages).map((m) => ({ step: m.step, type: m.type, text: m.text.slice(0, 300) }))
console.log(JSON.stringify(out, null, 1))
await browser.close()
