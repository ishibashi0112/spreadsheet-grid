import { open, waitGrid, sleep, solidNotices } from './lib.mjs'
const { browser, page, consoleMsgs, errors } = await open('/')
await waitGrid(page)
await sleep(2500)
await page.evaluate(() => { window.__grid.setScrollPosition({ top: 1200 }) })
await sleep(500)
await page.evaluate(() => window.__app.setFeature('contextMenuStandard', true))
for (const wait of [300, 1500, 3000]) {
  await sleep(wait)
  const cell = page.locator('.ssg-root [role="gridcell"]').nth(12)
  console.log('cell text', await cell.innerText(), 'box', JSON.stringify(await cell.boundingBox()))
  await cell.click({ button: 'right' })
  await sleep(800)
  console.log(`after ${wait}ms: menus`, await page.locator('[role="menu"]').count(), 'items', (await page.locator('[role="menu"] [role^="menuitem"]').allInnerTexts()).length)
  await page.screenshot({ path: `/tmp/dogfood-lazy/solid-vite-shots/05-ctx-${wait}.png` })
  await page.keyboard.press('Escape')
}
console.log(JSON.stringify(solidNotices(consoleMsgs)), errors)
await browser.close()