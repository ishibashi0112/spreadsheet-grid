// 読み込みに失敗した機能
import { open, waitGrid, sleep, short, solidNotices } from './lib.mjs'
const BASE = process.env.BASE ?? 'http://localhost:4303'
{
  const { browser, page, consoleMsgs, errors, requests } = await open('/')
  await waitGrid(page)
  await sleep(2500)
  let fail = true
  await page.route(/(lazy-chunks|assets)\/headerFilters-/, async (route) => { if (fail) await route.abort(); else await route.continue() })
  await page.evaluate(() => window.__app.setFeature('headerFilters', true))
  await sleep(2500)
  console.log('J1 busy', await page.locator('.ssg-root--loading').count(), 'header filter row', await page.locator('.ssg-header-filter-row').count())
  console.log('J1 console errors', JSON.stringify(consoleMsgs.filter((m) => m.type === 'error').map((m) => m.text.slice(0, 300))))
  // 編集はできるか
  await page.evaluate(() => { window.__grid.setActiveCell({ row: 0, col: 1 }); window.__grid.focus() })
  await page.keyboard.type('Ok1'); await page.keyboard.press('Enter'); await sleep(300)
  console.log('J1 edit after failure', await page.evaluate(() => window.__app.getRows()[0].name))
  // 次に読む: 外して戻す
  fail = false
  await page.evaluate(() => window.__app.setFeature('headerFilters', false))
  await sleep(300)
  await page.evaluate(() => window.__app.setFeature('headerFilters', true))
  await sleep(2500)
  console.log('J1 retry by toggling prop: header filter row', await page.locator('.ssg-header-filter-row').count())
  // 別の機能を足すと読み直すか
  await page.evaluate(() => window.__app.setFeature('find', true))
  await sleep(2500)
  console.log('J1 after adding another feature: header filter row', await page.locator('.ssg-header-filter-row').count(), 'find ok', await page.evaluate(() => { window.__grid.openFind('a'); return 1 }), await page.locator('.ssg-find-bar').count())
  console.log('J1 notices', JSON.stringify(solidNotices(consoleMsgs).filter((m) => m.type !== 'error').map((m) => m.text.split('\n')[0])), errors)
  await browser.close()
}
{
  // 最初に要る機能(dateTimeEditors)の読み込みに失敗
  const { browser, page, consoleMsgs, errors } = await open('/__none')
  await page.route(/(lazy-chunks|assets)\/dateTimeEditors-/, (route) => route.abort())
  await page.goto(BASE + '/')
  await waitGrid(page, 20000).catch((e) => console.log('J2 waitGrid failed', String(e).slice(0, 100)))
  await sleep(1500)
  console.log('J2 rows', await page.locator('.ssg-root [role="row"][aria-rowindex]').count(), 'log', JSON.stringify(await page.evaluate(() => window.__log.map((e) => e.kind))))
  console.log('J2 console errors', JSON.stringify(consoleMsgs.filter((m) => m.type === 'error').map((m) => m.text.slice(0, 300))))
  // 日付のセルを編集
  await page.evaluate(() => { window.__grid.setActiveCell({ row: 0, col: 5 }); window.__grid.focus() })
  await page.keyboard.press('F2')
  await sleep(600)
  console.log('J2 date editor', await page.locator('.ssg-cell-editor').count(), await page.locator('.ssg-cell-editor input').first().getAttribute('type').catch(() => '-'))
  await page.keyboard.type('2026-01-05'); await page.keyboard.press('Enter'); await sleep(400)
  console.log('J2 date value', await page.evaluate(() => window.__app.getRows()[0].arrivedAt))
  console.log('J2 notices', JSON.stringify(solidNotices(consoleMsgs).filter((m) => m.type !== 'error').map((m) => m.text.split('\n')[0])), errors)
  await browser.close()
}