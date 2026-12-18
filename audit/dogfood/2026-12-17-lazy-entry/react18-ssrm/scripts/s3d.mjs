import { open, sleep, interesting, waitForGrid, step, cell } from './lib.mjs'
const { browser, page, consoleMessages } = await open()
await waitForGrid(page, 't2')
await (await cell(page, 't2', 1, 'name')).click(); await page.keyboard.type('E1'); await page.keyboard.press('Enter'); await sleep(200)
await (await cell(page, 't2', 2, 'memo')).click(); await page.keyboard.type('E2'); await page.keyboard.press('Enter'); await sleep(200)
const st = () => page.evaluate(() => ({ canUndo: window.__app.t2().canUndo(), focus: document.activeElement?.className?.slice(0, 40), inT2: !!document.activeElement?.closest('[data-testid=t2]') }))
const toggles = (process.argv[2] ?? 'all') === 'all' ? [
  { fillHandle: true }, { rowDrag: true }, { pagination: true },
  { fillHandle: false }, { rowDrag: false }, { contextMenu: 'standard' }, { fillHandle: true }, { contextMenu: 'off' },
  { rowDrag: true, fillHandle: false }, { contextMenu: 'custom', fillHandle: true }, { contextMenu: 'off', rowDrag: false, fillHandle: false },
  { rowEdit: true, newRow: true }, { rowEdit: false, newRow: false, pagination: false },
] : JSON.parse(process.argv[2])
const trace = [{ t: 'start', ...(await st()) }]
for (const t of toggles) {
  await page.evaluate((t) => window.__app.setT2(t), t)
  await sleep(1200)
  trace.push({ t: JSON.stringify(t), ...(await st()) })
}
await page.keyboard.press('Control+z'); await sleep(300)
const afterKey = await page.evaluate(() => [window.__app.rows2()[1].name, window.__app.rows2()[2].memo])
console.log(await page.evaluate(() => window.__app.entry), JSON.stringify(trace, null, 0).replaceAll('},{', '},\n{'))
console.log('ctrl+z ->', afterKey)
console.log(JSON.stringify(interesting(consoleMessages).map((m) => m.step + ' ' + m.text.slice(0, 200))))
await browser.close()
