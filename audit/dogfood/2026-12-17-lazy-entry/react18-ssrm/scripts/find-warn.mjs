import { open, sleep, interesting, appLog, waitForGrid, step } from './lib.mjs'
const variant = process.argv[2] ?? 'only-find'
const { browser, page, consoleMessages } = await open()
await waitForGrid(page, 't2'); await waitForGrid(page, 't1')
await sleep(500)
if (variant === 'no-t1') { step.name = 'unmount-t1'; await page.evaluate(() => window.__app.setT1({ mounted: false })); await sleep(500) }
if (variant === 'pre') { step.name = 'pre'; for (const f of ['fillHandle','rowDrag','pagination','newRow','rowEdit']) { await page.evaluate((f) => window.__app.setT2({ [f]: true }), f); await sleep(800) } }
if (variant === 't1find') { step.name = 't1find'; await page.evaluate(() => window.__app.setT1({ find: true })); await sleep(1500) }
step.name = 'find'
await page.evaluate(() => window.__app.setT2({ find: true }))
await sleep(2000)
const hasBar = await page.evaluate(() => !!document.querySelector('[data-testid=t2] .ssg-find-bar') )
console.log(variant, 'entry', await page.evaluate(() => window.__app.entry), 'findbar', hasBar)
console.log(JSON.stringify(interesting(consoleMessages).map((m) => ({ step: m.step, text: m.text.slice(0, 160) }))))
await browser.close()
