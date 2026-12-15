const { open, sleep } = require('./helpers.cjs')
;(async () => {
  const { browser, page, logs } = await open({ path: '/#/manual' })
  await sleep(1500)
  const act = () => page.evaluate(() => { const a = document.activeElement; return a ? (a.tagName + '.' + (a.className || '').split(' ')[0] + (a.getAttribute('aria-label') ? '[' + a.getAttribute('aria-label') + ']' : '') + ':' + (a.tagName === 'SELECT' ? a.value : (a.value ?? a.textContent ?? '')).slice(0, 14)) : null })
  await page.click('[data-testid=manual-open-adv]'); await sleep(600)
  console.log('open ->', await act())
  await page.keyboard.press('Enter'); await sleep(300)
  console.log('Enter ->', await act(), 'rows', await page.locator('.ssg-advanced-filter-row').count())
  const order = []
  for (let i = 0; i < 16; i++) { await page.keyboard.press('Tab'); await sleep(60); order.push(await act()) }
  console.log('Tab order:\n ' + order.join('\n '))
  // Shift+Tab から + 条件
  await page.locator('.ssg-advanced-filter-add-button >> text=+ 条件').first().focus()
  const back = []
  for (let i = 0; i < 5; i++) { await page.keyboard.press('Shift+Tab'); await sleep(60); back.push(await act()) }
  console.log('Shift+Tab from +条件:\n ' + back.join('\n '))
  // 列の選択をキーボードで(閉じた select で ↓)
  await page.locator('.ssg-advanced-filter-column').first().focus()
  for (let i = 0; i < 5; i++) await page.keyboard.press('ArrowDown')
  await sleep(200)
  console.log('column after 5x ArrowDown', await act())
  await page.keyboard.press('Tab'); await sleep(80); console.log('Tab ->', await act())
  await page.keyboard.press('Tab'); await sleep(80); console.log('Tab ->', await act())
  await page.keyboard.press('Space'); await sleep(150)
  console.log('pressed', await page.$$eval('.ssg-advanced-filter-choice[aria-pressed=true]', e => e.map(x => x.textContent)), 'state', await page.textContent('.ssg-advanced-filter-state'))
  // 適用まで Tab
  for (let i = 0; i < 30; i++) { const a = await act(); if (a.includes(':適用')) break; await page.keyboard.press('Tab'); await sleep(40) }
  console.log('on apply?', await act())
  const f0 = await page.evaluate(() => window.__manualLog.filters.length)
  await page.keyboard.press('Enter'); await sleep(600)
  console.log('apply -> filters+', (await page.evaluate(() => window.__manualLog.filters.length)) - f0, 'focus', await act())
  console.log('payload', JSON.stringify(await page.evaluate(() => window.__manualLog.filters.at(-1))))
  console.log('count', await page.textContent('[data-testid=manual-count]'))
  await browser.close()
})()
