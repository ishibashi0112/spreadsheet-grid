import { open, sleep, solidNotices } from './lib.mjs'
const { browser, page, consoleMsgs, errors } = await open('/?page=both')
await sleep(5000)
console.log(await page.evaluate(() => [...document.querySelectorAll('.ssg-root')].map((r) => ({ h: r.getBoundingClientRect().height, rows: r.querySelectorAll('[role="row"][aria-rowindex]').length, busy: r.classList.contains('ssg-root--loading') }))))
console.log('log', JSON.stringify(await page.evaluate(() => window.__log.map((e) => e.kind))))
console.log('notices', JSON.stringify(solidNotices(consoleMsgs).map((m) => m.text.split('\n')[0])), errors)

await browser.close()