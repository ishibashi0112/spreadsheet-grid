// ノートの書き方(onSettled でハンドルを呼ぶ)が動くか
import { open, sleep, waitGrid, solidNotices } from './lib.mjs'
const { browser, page, consoleMsgs, errors } = await open(process.argv[2] ?? '/?restore=1')
await waitGrid(page, 20000).catch(() => {})
await sleep(2500)
console.log('log', JSON.stringify(await page.evaluate(() => window.__log.map((e) => e.kind))))
console.log('sort', JSON.stringify(await page.evaluate(() => window.__grid?.getState().sort)), 'atBottom', await page.evaluate(() => window.__grid?.isAtBottom()))
console.log('errors', errors.map((e) => e.split('\n').slice(0, 2).join(' ')))
console.log('console errors', consoleMsgs.filter((m) => m.type === 'error').map((m) => m.text.slice(0, 200)))
await browser.close()