import { open, sleep, interesting, appLog, waitForGrid, step, cell } from './lib.mjs'
const variant = process.argv[2] ?? 'full-seq'
const { browser, page, consoleMessages } = await open()
await waitForGrid(page, 't2')
await page.evaluate(() => { window.__app.setT2({ contextMenu: 'standard' }) })
await sleep(1500)
const menuOpen = () => page.evaluate(() => [...document.querySelectorAll('[role=menu]')].length)
if (variant !== 'no-edit') {
  await (await cell(page, 't2', 0, 'name')).click()
  await page.keyboard.type('EDIT-A'); await page.keyboard.press('Enter'); await sleep(300)
}
if (variant !== 'no-range') {
  await (await cell(page, 't2', 2, 'qty')).click()
  await (await cell(page, 't2', 5, 'price')).click({ modifiers: ['Shift'] }); await sleep(200)
}
if (variant !== 'no-scroll') { await page.evaluate(() => window.__app.t2().setScrollPosition({ top: 300 })); await sleep(400) }
if (variant !== 'no-undo') { await page.keyboard.press('Control+z'); await sleep(300) }
const sp = await page.evaluate(() => window.__app.t2().getScrollPosition())
const r = []
const c = await cell(page, 't2', 8, 'name')
await c.click({ button: 'right' })
for (let i = 0; i < 8; i++) { r.push(await menuOpen()); await sleep(100) }
const sp2 = await page.evaluate(() => window.__app.t2().getScrollPosition())
console.log(variant, 'scroll', sp, sp2, 'menu over time', r.join(','))
console.log(JSON.stringify(interesting(consoleMessages).map((m) => m.text.slice(0, 200))))
await browser.close()
