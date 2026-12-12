const { open, cellBox, ctrlClick, ctrlDrag, drag, snapshot, colHeaderBox, visibleRowKeys } = require('./lib.cjs')
const R = (s) => JSON.stringify(s.ranges)
;(async () => {
  const { browser, page, logs } = await open('n=20000&f=excel,fill,find,dark')
  const vis = await visibleRowKeys(page)
  const k = (i) => vis[i].key
  const setup = async () => {
    await drag(page, await cellBox(page, k(0), 'memo'), await cellBox(page, k(1), 'memo'))
    await ctrlDrag(page, await cellBox(page, k(3), 'owner'), await cellBox(page, k(4), 'owner'))
    await ctrlDrag(page, await cellBox(page, k(6), 'memo'), await cellBox(page, k(8), 'memo'))
  }
  // getExportData(rangeIndex なし、つながらない)
  await setup()
  const ex = await page.evaluate(() => { const d = window.__grid.getExportData({ scope: 'selection' }); return d.rows.length + 'x' + d.columns.length + ' ' + JSON.stringify(d.rows[0]) })
  console.log('export no rangeIndex', ex)
  console.log('selectedRows', JSON.stringify(await page.evaluate(() => window.__grid.getSelectedRows().map((r) => r.id))))
  await page.screenshot({ path: '../shots/t17-dark.png', clip: { x: 0, y: 160, width: 1100, height: 400 } })
  // Ctrl+D: 最後の範囲だけ
  await page.keyboard.press('Control+d'); await page.waitForTimeout(300)
  console.log('Ctrl+D', JSON.stringify((await page.evaluate(() => window.__diff())).map((c) => `${c.id}.${c.key}=${c.after}`)), R(await snapshot(page)))
  await page.keyboard.press('Control+z'); await page.waitForTimeout(300)
  // フィルハンドル: 最後の範囲の右下
  await setup()
  const fh = await page.locator('.ssg-fill-handle').first().boundingBox().catch(() => null)
  console.log('fill handle box', JSON.stringify(fh), 'last range bottom-right cell', JSON.stringify(await cellBox(page, k(8), 'memo')))
  if (fh) {
    const to = await cellBox(page, k(11), 'memo')
    await drag(page, { x: fh.x + fh.width / 2, y: fh.y + fh.height / 2 }, { x: to.x, y: to.y })
    await page.waitForTimeout(400)
    console.log('fill', JSON.stringify((await page.evaluate(() => window.__diff())).map((c) => `${c.id}.${c.key}=${c.after}`)))
    await page.keyboard.press('Control+z'); await page.waitForTimeout(300)
  }
  // 検索と置換: 選んだ範囲だけ
  await setup()
  await page.keyboard.press('Control+h'); await page.waitForTimeout(400)
  const bar = await page.evaluate(() => document.querySelector('.ssg-find-bar')?.innerText)
  console.log('find bar', JSON.stringify(bar))
  const scopeBox = page.locator('.ssg-find-bar input[type=checkbox], .ssg-find-bar [role=checkbox], .ssg-find-bar button', { hasText: /範囲/ })
  console.log('scope controls', await page.evaluate(() => [...document.querySelectorAll('.ssg-find-bar label, .ssg-find-bar button')].map((e) => e.textContent + (e.getAttribute('aria-pressed') ?? '')).join(' | ')))
  await page.screenshot({ path: '../shots/t17-find.png', clip: { x: 0, y: 160, width: 1100, height: 400 } })
  console.log(logs.filter((l) => !l.includes('vite') && !l.includes('DevTools')).join('\n'))
  await browser.close()
})()
