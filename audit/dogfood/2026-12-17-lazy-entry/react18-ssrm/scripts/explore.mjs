import { open, sleep, interesting, appLog, waitForGrid, step } from './lib.mjs'
const { browser, page, consoleMessages } = await open()
await waitForGrid(page, 't2'); await waitForGrid(page, 't1')
const reqs = []
page.on('request', (r) => reqs.push(r.url().replace('http://localhost:4304', '')))
const info = await page.evaluate(() => {
  const root = document.querySelector('[data-testid=t2] .ssg-root')
  const scrollers = [...root.querySelectorAll('*')].filter((el) => el.scrollHeight > el.clientHeight + 5 && getComputedStyle(el).overflowY !== 'visible').map((el) => el.className + ' ' + el.scrollHeight + '/' + el.clientHeight)
  return { scrollers }
})
console.log(info)
for (const f of ['fillHandle', 'rowDrag', 'pagination', 'newRow', 'rowEdit', 'find']) {
  reqs.length = 0
  step.name = f; await page.evaluate((f) => window.__app.setT2({ [f]: true }), f)
  await sleep(1500)
  console.log(f, reqs)
}
reqs.length = 0
step.name='custom'; await page.evaluate(() => window.__app.setT2({ contextMenu: 'custom' })); await sleep(1500); console.log('custom', reqs)
reqs.length = 0
step.name='standard'; await page.evaluate(() => window.__app.setT2({ contextMenu: 'standard' })); await sleep(1500); console.log('standard', reqs)
console.log((await appLog(page)).join('\n'))
console.log(JSON.stringify(interesting(consoleMessages), null, 1))
await browser.close()
