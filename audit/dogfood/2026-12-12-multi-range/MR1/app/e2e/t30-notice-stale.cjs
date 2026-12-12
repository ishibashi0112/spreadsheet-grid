const L = require('./lib.cjs')
;(async () => {
  const { browser, page } = await L.open({ viewport: { width: 1100, height: 600 } })
  await L.click(page, 'EX-00001', 'applicant'); await L.click(page, 'EX-00005', 'amount', ['Control'])
  await page.keyboard.press('Control+c'); await page.waitForTimeout(300)
  // 範囲を直して成功するコピー
  await L.drag(page, ['EX-00001', 'amount'], ['EX-00003', 'amount']); await L.drag(page, ['EX-00001', 'applicant'], ['EX-00003', 'applicant'], ['Control'])
  await page.keyboard.press('Control+c'); await page.waitForTimeout(200)
  console.log('clipboard', JSON.stringify(await page.evaluate(() => navigator.clipboard.readText())), 'notice', await page.evaluate(() => [...document.querySelectorAll('.ssg-grid-notice')].map((n) => n.textContent)))
  await page.screenshot({ path: '/tmp/dogfood-mr/MR1/shots/30-stale-notice-after-success.png' })
  await browser.close()
})()
