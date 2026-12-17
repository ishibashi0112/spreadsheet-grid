// 読み込み中に確定した編集は元に戻すの履歴に入るか
import { open, sleep, interesting, waitForGrid, step, cell } from './lib.mjs'
const DELAY = 2500
const { browser, page, consoleMessages } = await open({ routes: async (p) => p.route(/\/(pagination|rowDrag)-[A-Za-z0-9_-]+\.js/, async (r) => { await sleep(DELAY); await r.continue() }) })
await waitForGrid(page, 't2')
const st = () => page.evaluate(() => ({ canUndo: window.__app.t2().canUndo(), rows: [window.__app.rows2()[1].name, window.__app.rows2()[2].memo] }))
await (await cell(page, 't2', 1, 'name')).click(); await page.keyboard.type('E1'); await page.keyboard.press('Enter'); await sleep(200)
const r = { afterE1: await st() }
await (await cell(page, 't2', 2, 'memo')).click(); await page.keyboard.type('E2')
await page.evaluate(() => window.__app.setT2({ pagination: true }))
await sleep(400)
await page.keyboard.press('Enter'); await sleep(300)
r.afterE2CommitDuringLoad = await st()
await sleep(DELAY + 800)
r.afterLoad = await st()
await page.keyboard.press('Control+z'); await sleep(300)
r.afterUndo1 = await st()
await page.keyboard.press('Control+z'); await sleep(300)
r.afterUndo2 = await st()
console.log(await page.evaluate(() => window.__app.entry), JSON.stringify(r, null, 1))
console.log(JSON.stringify(interesting(consoleMessages).map((m) => m.step + ' ' + m.text.slice(0, 200))))
await browser.close()
