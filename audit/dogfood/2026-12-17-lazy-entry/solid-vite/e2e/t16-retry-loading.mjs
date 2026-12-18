import { open, waitGrid, sleep, short, solidNotices } from './lib.mjs'
{
  // 失敗した機能を、表を外して付け直したときに読み直すか
  const { browser, page, consoleMsgs, errors, requests } = await open('/')
  await waitGrid(page); await sleep(2000)
  let fail = true
  await page.route(/(lazy-chunks|assets)\/headerFilters-/, async (route) => { if (fail) await route.abort(); else await route.continue() })
  await page.evaluate(() => window.__app.setFeature('headerFilters', true)); await sleep(2000)
  console.log('R failed: row', await page.locator('.ssg-header-filter-row').count())
  fail = false
  requests.length = 0
  await page.click('#btn-toggle-mount'); await sleep(300); await page.click('#btn-toggle-mount'); await sleep(2500)
  console.log('R after remount: row', await page.locator('.ssg-header-filter-row').count(), 'requests', requests.filter((u) => /headerFilters/.test(u)).map(short))
  console.log('R console errors', consoleMsgs.filter((m) => m.type === 'error').length)
  await browser.close()
}
{
  // loading の間に打った文字(機能の読み込み中と同じか)
  const { browser, page, consoleMsgs, errors } = await open('/?loading=1')
  await page.waitForSelector('.ssg-root [role="row"][aria-rowindex]'); await sleep(2000)
  await page.evaluate(() => { window.__grid.setActiveCell({ row: 1, col: 1 }); window.__grid.focus() })
  await page.keyboard.type('Zed'); await sleep(400)
  console.log('L editor?', await page.locator('.ssg-cell-editor').count(), 'row1', await page.evaluate(() => window.__app.getRows()[1].name), 'notices visible', await page.evaluate(() => [...document.querySelectorAll('[role="status"],[role="alert"]')].map((e) => e.textContent).filter(Boolean)))
  await browser.close()
}