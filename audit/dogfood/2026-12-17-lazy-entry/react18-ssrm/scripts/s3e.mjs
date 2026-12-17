// loading の切り替えだけ(編集の確定なし)で履歴が残るか / loading の間に確定した値はどこへ
import { open, sleep, interesting, waitForGrid, cell } from './lib.mjs'
const { browser, page, consoleMessages } = await open()
await waitForGrid(page, 't2')
const st = () => page.evaluate(() => ({ canUndo: window.__app.t2().canUndo(), canRedo: window.__app.t2().canRedo?.(), rows: [window.__app.rows2()[1].name, window.__app.rows2()[2].memo, window.__app.rows2()[3].memo] }))
await (await cell(page, 't2', 1, 'name')).click(); await page.keyboard.type('E1'); await page.keyboard.press('Enter'); await sleep(200)
const r = { afterE1: await st() }
await page.evaluate(() => window.__app.setT2({ loading: true })); await sleep(400)
await page.evaluate(() => window.__app.setT2({ loading: false })); await sleep(400)
r.afterToggleOnly = await st()
// エディタを開いて loading → Escape で取り消し
await (await cell(page, 't2', 2, 'memo')).click(); await page.keyboard.type('E2')
await page.evaluate(() => window.__app.setT2({ loading: true })); await sleep(400)
await page.keyboard.press('Escape'); await sleep(300)
await page.evaluate(() => window.__app.setT2({ loading: false })); await sleep(400)
r.afterEscapeDuringLoading = await st()
// エディタを開いて loading → 表の外を押して確定
await (await cell(page, 't2', 3, 'memo')).click(); await page.keyboard.type('E3')
await page.evaluate(() => window.__app.setT2({ loading: true })); await sleep(400)
await page.mouse.click(5, 5); await sleep(300)
await page.evaluate(() => window.__app.setT2({ loading: false })); await sleep(400)
r.afterBlurCommitDuringLoading = await st()
// その後の編集は履歴に入るか
await (await cell(page, 't2', 4, 'name')).click(); await page.keyboard.type('E4'); await page.keyboard.press('Enter'); await sleep(300)
r.afterE4 = await st()
await page.keyboard.press('Control+z'); await sleep(300)
r.afterUndoE4 = { ...(await st()), row4: await page.evaluate(() => window.__app.rows2()[4].name) }
await page.keyboard.press('Control+z'); await sleep(300)
r.afterUndo2 = { ...(await st()), row4: await page.evaluate(() => window.__app.rows2()[4].name) }
console.log(await page.evaluate(() => window.__app.entry), JSON.stringify(r, null, 1))
console.log(JSON.stringify(interesting(consoleMessages).map((m) => m.step + ' ' + m.text.slice(0, 200))))
await browser.close()
