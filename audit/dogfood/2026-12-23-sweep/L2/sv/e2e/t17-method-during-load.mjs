// 機能の prop を足した直後(読み込み中)にハンドルのメソッドを呼ぶ
import { open, waitGrid, sleep, solidNotices } from './lib.mjs'
const { browser, page, consoleMsgs, errors } = await open(process.argv[2] ?? '/?native=1')
await waitGrid(page); await sleep(2000)
const r = await page.evaluate(async () => {
  window.__app.setFeature('find', true)
  window.__app.setFeature('pagination', true)
  await Promise.resolve(); await new Promise((r) => setTimeout(r, 0))
  window.__grid.openFind('ノート')
  window.__grid.setPage(3)
  return { pageInfo: window.__grid.getPageInfo() }
})
await sleep(2500)
console.log('immediately', JSON.stringify(r))
console.log('after load: find bar', await page.locator('.ssg-find-bar').count(), 'pageInfo', JSON.stringify(await page.evaluate(() => window.__grid.getPageInfo())))
console.log('console', JSON.stringify(consoleMsgs.filter((m) => m.type !== 'debug' && !m.text.includes('[vite]')).map((m) => m.type + ':' + m.text.slice(0, 300))))
console.log('notices', JSON.stringify(solidNotices(consoleMsgs).map((m) => m.text.split('\n').slice(0, 2).join(' ').slice(0, 300))), errors)
await browser.close()