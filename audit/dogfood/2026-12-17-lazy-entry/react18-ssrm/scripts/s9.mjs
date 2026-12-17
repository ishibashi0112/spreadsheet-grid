import { open, sleep, interesting, waitForGrid, step } from './lib.mjs'
const reqs = []
const { browser, page, consoleMessages } = await open()
page.on('request', (r) => { const m = r.url().match(/\/([A-Za-z]+)-[A-Za-z0-9_-]+\.js/); if (m) reqs.push(m[1]) })
await waitForGrid(page, 't2')
await sleep(500)
reqs.length = 0
const r1 = await page.evaluate(() => Promise.race([window.__app.t2().print({ scope: 'view' }).then((r) => JSON.stringify(r)), new Promise((r) => setTimeout(() => r('timeout'), 15000))]))
const r2 = await page.evaluate(() => Promise.race([window.__app.t1().print({ scope: 'view' }).then((r) => JSON.stringify(r)), new Promise((r) => setTimeout(() => r('timeout'), 15000))]))
console.log(await page.evaluate(() => window.__app.entry), { r1, r2, reqs })
console.log(JSON.stringify(interesting(consoleMessages).map((m) => m.text.slice(0, 200))))
await browser.close()
