// 骨組みの間の操作・ref・外して付け直す・prop を外す / 戻す・preload・print・失敗
import { open, waitGrid, sleep, short, solidNotices } from './lib.mjs'
const BASE = process.env.BASE ?? 'http://localhost:4303'
const isLazyChunk = (u, name) => new RegExp(`(lazy-chunks|assets)/${name}-[A-Za-z0-9_-]+\\.(jsx|js)`).test(u)

// C) 骨組みの間(dateTimeEditors を 3 秒遅らせる)
{
  const { browser, page, consoleMsgs, errors, requests } = await open('/__none')
  await page.route(/(lazy-chunks|assets)\/dateTimeEditors-/, async (route) => { await sleep(3000); await route.continue() })
  await page.goto(BASE + '/')
  await page.waitForSelector('.ssg-root', { timeout: 20000 })
  await sleep(500)
  const sk = await page.evaluate(() => ({
    roots: document.querySelectorAll('.ssg-root').length, loadingClass: !!document.querySelector('.ssg-root--loading'),
    inert: !!document.querySelector('[inert] .ssg-root'), dataRows: document.querySelectorAll('.ssg-root [role="row"][aria-rowindex] [role="gridcell"]').length,
    log: window.__log.map((e) => e.kind), grid: typeof window.__grid,
    text: document.querySelector('.ssg-root')?.innerText.slice(0, 120).replace(/\s+/g, ' '),
  }))
  console.log('C skeleton', JSON.stringify(sk))
  await page.screenshot({ path: '/tmp/dogfood-lazy/solid-vite-shots/07-skeleton.png' })
  // 骨組みを押して打つ / 見出しを押す
  await page.mouse.click(300, 250)
  await page.keyboard.type('abc')
  await page.keyboard.press('Control+f')
  await sleep(3500)
  await waitGrid(page)
  console.log('C after load: log', JSON.stringify(await page.evaluate(() => window.__log.map((e) => e.kind + (e.kind === 'ref' ? JSON.stringify(e.detail) : '')))), 'active', JSON.stringify(await page.evaluate(() => window.__grid.getActiveCell())))
  console.log('C focus in grid?', await page.evaluate(() => document.activeElement?.closest('.ssg-root') ? 'grid' : document.activeElement?.tagName))
  console.log('C notices', JSON.stringify(solidNotices(consoleMsgs).map((m) => m.text.split('\n')[0])), errors)
  await browser.close()
}

// F, G, E, D
{
  const { browser, page, consoleMsgs, errors, requests } = await open('/')
  await waitGrid(page)
  await sleep(2500)
  await page.evaluate(() => window.__app.setFeature('find', true))
  await sleep(2000)
  // G: prop を外す → 戻す
  requests.length = 0
  await page.evaluate(() => window.__grid.openFind('ノート'))
  await sleep(500)
  console.log('G find bar', await page.locator('.ssg-find-bar').count())
  await page.evaluate(() => window.__app.setFeature('find', false))
  await sleep(800)
  console.log('G after remove: find bar', await page.locator('.ssg-find-bar').count(), 'busy', await page.locator('.ssg-root--loading').count())
  await page.evaluate(() => { window.__grid.focus() })
  await page.keyboard.press('Control+f')
  await sleep(500)
  console.log('G Ctrl+F after remove: find bar', await page.locator('.ssg-find-bar').count())
  await page.keyboard.press('Escape')
  await page.evaluate(() => window.__app.setFeature('find', true))
  await sleep(300)
  console.log('G re-add: busy', await page.locator('.ssg-root--loading').count(), 'requests', requests.filter((u) => u.includes('spreadsheet-grid')).map(short))
  // F: 外して付け直す
  await page.evaluate(() => { window.__grid.setActiveCell({ row: 3, col: 2 }) })
  const logLen = await page.evaluate(() => window.__log.length)
  await page.click('#btn-toggle-mount')
  await sleep(500)
  console.log('F unmounted roots', await page.locator('.ssg-root').count(), 'old handle getState ok?', await page.evaluate(() => { try { return !!window.__grid.getState() } catch (e) { return String(e) } }))
  requests.length = 0
  await page.click('#btn-toggle-mount')
  const t0 = Date.now()
  await waitGrid(page)
  console.log('F remount ms', Date.now() - t0, 'busy seen?', 'log', JSON.stringify(await page.evaluate((n) => window.__log.slice(n).map((e) => e.kind + (e.kind === 'ref' ? JSON.stringify(e.detail) : '')), logLen)))
  console.log('F remount requests', requests.filter((u) => u.includes('spreadsheet-grid')).map(short))
  // E: preload
  requests.length = 0
  await page.click('#btn-preload')
  await sleep(1500)
  console.log('E preload requests', requests.filter((u) => /lazy-chunks|assets/.test(u)).map(short), 'log', JSON.stringify(await page.evaluate(() => window.__log.slice(-2))))
  await page.evaluate(() => window.__app.setFeature('pagination', true))
  const busy = await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => r(!!document.querySelector('.ssg-root--loading')))))
  console.log('E pagination after preload: busy', busy)
  // D: print
  requests.length = 0
  await page.evaluate(() => { window.print = () => { window.__printed = (window.__printed ?? 0) + 1 } })
  await page.click('#btn-print')
  await sleep(4000)
  console.log('D print requests', requests.filter((u) => /lazy-chunks|assets/.test(u)).map(short), 'printed', await page.evaluate(() => window.__printed), 'log', JSON.stringify(await page.evaluate(() => window.__log.filter((e) => e.kind === 'print'))))
  console.log('D iframes', await page.locator('iframe').count())
  console.log('notices', JSON.stringify(solidNotices(consoleMsgs).map((m) => m.text.split('\n')[0])), errors)
  await browser.close()
}