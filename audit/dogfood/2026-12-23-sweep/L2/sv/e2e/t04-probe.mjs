// いろいろな操作の知らせ(Solid の開発時の警告)を拾う
import { open, waitGrid, sleep, short, solidNotices } from './lib.mjs'
const { browser, page, consoleMsgs, errors } = await open('/')
await waitGrid(page)
await sleep(2500)
const step = async (name, fn) => {
  const n = consoleMsgs.length
  try { await fn() } catch (e) { console.log(name, 'ERR', String(e).slice(0, 200)) }
  await sleep(700)
  const ns = solidNotices(consoleMsgs.slice(n))
  console.log(`-- ${name}: ${ns.length ? ns.map((m) => m.text.split('\n')[0]).join(' | ') : 'none'}`)
}
const act = (r, c) => page.evaluate(([r, c]) => { window.__grid.setActiveCell({ row: r, col: c }); window.__grid.focus() }, [r, c])
await step('select editor F2', async () => { await act(1, 2); await page.keyboard.press('F2'); await sleep(400); await page.keyboard.press('Escape') })
await step('select editor type', async () => { await act(1, 2); await page.keyboard.type('x'); await sleep(400); await page.keyboard.press('Escape') })
await step('date editor F2', async () => { await act(1, 5); await page.keyboard.press('F2'); await sleep(600); await page.keyboard.press('Escape') })
await step('number editor', async () => { await act(1, 3); await page.keyboard.type('12'); await page.keyboard.press('Enter') })
await step('text editor', async () => { await act(1, 1); await page.keyboard.type('abc'); await page.keyboard.press('Enter') })
await step('right click (no menu prop)', async () => { await page.locator('.ssg-root [role="gridcell"]').nth(12).click({ button: 'right' }); await page.keyboard.press('Escape') })
await step('add contextMenuStandard', async () => { await page.evaluate(() => window.__app.setFeature('contextMenuStandard', true)); await sleep(2500) })
await step('right click after', async () => {
  const cell = page.locator('.ssg-root [role="gridcell"]').nth(12)
  await cell.click({ button: 'right' })
  await sleep(1000)
  console.log('   menus:', await page.locator('[role="menu"]').count(), 'items:', JSON.stringify(await page.locator('[role="menu"] [role^="menuitem"]').allInnerTexts()))
  await page.screenshot({ path: '/tmp/dogfood-lazy/solid-vite-shots/04-ctxmenu.png' })
  await page.keyboard.press('Escape')
})
await step('select editor F2 after swap', async () => { await act(1, 2); await page.keyboard.press('F2'); await sleep(400); await page.keyboard.press('Escape') })
console.log('errors', errors)
await browser.close()