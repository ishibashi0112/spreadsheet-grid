// 1 セルの範囲を 2 つ・3 つ足して「選んだ範囲だけ」
const L = require('./lib.cjs')
;(async () => {
  const { browser, page, logs } = await L.open('?tab=client', { viewport: { width: 1900, height: 900 } })
  await page.waitForTimeout(800)
  // 担当変更 は 2,4,6,11 行にある
  await L.click(page, 2, 'memo')
  await L.click(page, 6, 'memo', 'Control')
  await L.click(page, 11, 'memo', 'Control')
  console.log('ranges', JSON.stringify(await L.ranges(page)))
  await page.keyboard.press('Control+h')
  await page.waitForSelector('.ssg-find-bar-check input', { timeout: 3000 })
  const cb = page.locator('.ssg-find-bar-check input')
  console.log('checkbox disabled?', await cb.isDisabled())
  await cb.check()
  await page.locator('.ssg-find-bar-input').first().click()
  await page.keyboard.type('担当変更')
  await page.waitForTimeout(600)
  console.log('count', await page.locator('.ssg-find-bar-count').innerText(), 'checked', await cb.isChecked(), 'overlays', await page.locator('.ssg-find-scope-overlay').count())
  await page.screenshot({ path: '../shots/c8-single-cells.png' })
  // 2 つの 1 セル + 単一範囲の外の行
  console.log(L.noise(logs).join('\n'))
  await browser.close()
})()
