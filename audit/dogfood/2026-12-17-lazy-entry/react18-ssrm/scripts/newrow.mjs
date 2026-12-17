import { open, sleep, interesting, waitForGrid, step, cell } from './lib.mjs'
const how = process.argv[2] ?? 'focusNewRow'
const initial = process.argv[3] === 'initial'
const { browser, page, consoleMessages } = await open()
await waitForGrid(page, 't2')
if (initial) { await page.evaluate(() => window.__app.setT2({ mounted: false })); await sleep(200); await page.evaluate(() => window.__app.setT2({ mounted: true, newRow: true })); await sleep(1500); await waitForGrid(page, 't2') }
else { await page.evaluate(() => window.__app.setT2({ newRow: true })); await sleep(1500) }
const ae = () => page.evaluate(() => { const a = document.activeElement; return a ? `${a.tagName}.${a.className}`.slice(0, 80) : null })
if (how === 'focusNewRow') {
  await (await cell(page, 't2', 1, 'name')).click(); await sleep(200)
  await page.evaluate(() => window.__app.t2().focusNewRow())
} else {
  await page.evaluate(() => window.__app.t2().scrollToBottom()); await sleep(500)
  await page.locator('[data-testid=t2] [data-ssg-new-row] [data-ssg-col-key="name"]').first().click()
}
await sleep(400)
const info1 = { ae: await ae(), active: await page.evaluate(() => window.__app.t2().getActiveCell()) }
await page.keyboard.type('NEWNAME', { delay: 30 })
await sleep(300)
const info2 = { ae: await ae(), editorVal: await page.evaluate(() => document.querySelector('[data-testid=t2] .ssg-cell-editor-input')?.value ?? null) }
await page.keyboard.press('Enter')
await sleep(600)
console.log(how, initial ? 'initial' : 'added', JSON.stringify({ info1, info2, last: await page.evaluate(() => window.__app.rows2().slice(-2)), len: await page.evaluate(() => window.__app.rows2().length) }))
console.log(JSON.stringify(interesting(consoleMessages).map((m) => m.text.slice(0, 200))))
await browser.close()
