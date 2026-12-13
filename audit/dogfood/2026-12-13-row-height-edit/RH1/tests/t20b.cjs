const L = require('./lib.cjs')
;(async () => {
  const { browser, page } = await L.open({ path: '/?mode=cell' })
  const r = await page.evaluate(() => window.__grid().setCellValues([{ rowKey: 5, columnKey: 'unitPrice', value: 100 }]))
  await page.waitForTimeout(200)
  const row5 = await L.rowById(page, 5)
  console.log('cell mode setCellValues', JSON.stringify(r), 'has amount?', 'amount' in row5)
  // row mode, not editing
  await page.getByText('行で編集').click(); await page.waitForTimeout(200)
  await page.evaluate(() => window.__grid().setCellValues([{ rowKey: 6, columnKey: 'unitPrice', value: 100 }])); await page.waitForTimeout(200)
  const row6 = await L.rowById(page, 6)
  console.log('row mode, not editing: has amount?', 'amount' in row6)
  await browser.close()
})()
