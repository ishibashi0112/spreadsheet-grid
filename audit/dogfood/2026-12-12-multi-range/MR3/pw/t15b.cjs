const { open, cellBox, ctrlClick, visibleRowKeys } = require('./lib.cjs')
const notice = (page) => page.evaluate(() => [...document.querySelectorAll('.ssg-grid-notice')].map((e) => e.textContent).join(' | '))
;(async () => {
  const { browser, page } = await open('n=20000')
  const vis = await visibleRowKeys(page)
  await page.mouse.click(...Object.values(await cellBox(page, vis[0].key, 'memo')))
  await ctrlClick(page, ...Object.values(await cellBox(page, vis[3].key, 'amount')))
  for (const [key, wait] of [['Control+c', 150], ['Control+x', 150], ['Control+x', 600], ['Control+c', 600]]) {
    await page.keyboard.press(key); await page.waitForTimeout(wait)
    console.log(key, wait, '->', await notice(page))
  }
  await page.waitForTimeout(3000)
  console.log('after 3s ->', await notice(page))
  await page.keyboard.press('Control+x'); await page.waitForTimeout(100)
  console.log('cut fresh ->', await notice(page))
  await browser.close()
})()
