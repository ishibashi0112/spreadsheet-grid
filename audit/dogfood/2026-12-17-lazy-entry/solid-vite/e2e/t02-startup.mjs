// 起動の時系列: 骨組み → 表、ref / onSettled / effect の順、dateTimeEditors を読むか
import { readFileSync } from 'node:fs'
import { open, waitGrid, sleep, short, solidNotices } from './lib.mjs'
const path = process.argv[2] ?? '/'
const { browser, context, page, consoleMsgs, errors, requests } = await open('about:blank'.length ? '/__blank' : '/')
await context.addInitScript({ content: readFileSync(new URL('./timeline.js', import.meta.url), 'utf8') })
requests.length = 0
await page.goto((process.env.BASE ?? 'http://localhost:4303') + path)
await waitGrid(page)
await sleep(2500)
console.log('timeline', JSON.stringify(await page.evaluate(() => window.__timeline)))
console.log('log', JSON.stringify(await page.evaluate(() => window.__log)))
console.log('lazy-chunks(feature)', requests.filter((u) => /lazy-chunks\/(?!chunk-)/.test(u)).map(short))
console.log('notices', JSON.stringify(solidNotices(consoleMsgs)))
console.log('errors', errors)
await browser.close()