// 見出しの欄を消したあと、表の行が戻るか(詳細フィルターあり / なし)
const { chromium } = require('playwright')
const base = process.argv[2]
const withAdv = process.argv[3] === 'adv'
;(async () => {
  const browser = await chromium.launch()
  const page = await browser.newPage({ viewport: { width: 1400, height: 800 } })
  const errs = []
  page.on('pageerror', (e) => errs.push(e.message))
  await page.goto(`${base}/?view=${process.argv[4] || "adv"}`)
  await page.waitForSelector('.ssg-root')
  await page.waitForTimeout(600)
  if (withAdv) {
    await page.evaluate(() => window.__grid.applyState({ filters: { advancedFilter: { join: 'or', items: [{ columnKey: 'area', filter: { kind: 'set', values: ['関東'] } }, { columnKey: 'amount', filter: { kind: 'numberSet', condition: { mode: 'comparison', operator: '>=', value: 300000 }, set: null } }] } } }))
    await page.waitForTimeout(300)
  }
  const count = () => page.evaluate(() => ({ exp: window.__grid.getExportData().rows.length, dom: document.querySelector('.ssg-root').innerText.split('\n')[0], state: JSON.stringify(window.__grid.getState().filters.columnFilters) }))
  console.log('start', await count())
  const box = page.getByRole('textbox', { name: '数量 のフィルター' })
  await box.click()
  await page.keyboard.type('>=50', { delay: 25 })
  await page.keyboard.press('Enter')
  await page.waitForTimeout(500)
  console.log('typed', await count())
  await box.click()
  await page.keyboard.press('Control+a')
  await page.keyboard.press('Backspace')
  for (const t of [100, 400, 1000, 2000]) {
    await page.waitForTimeout(t)
    console.log('after backspace +' + t, await count(), 'box=', await box.inputValue())
  }
  await page.keyboard.press('Enter')
  await page.waitForTimeout(800)
  console.log('after enter', await count())
  await page.screenshot({ path: `out/probe-clear-${withAdv ? 'adv' : 'none'}.png` })
  console.log('errs', errs)
  await browser.close()
})()
