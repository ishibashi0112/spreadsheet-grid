// セル単位(新しい props なし): 最後の列での Tab の行き先
const { chromium } = require('playwright')
const URL = process.argv[2]
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
;(async () => {
  const browser = await chromium.launch()
  const page = await browser.newPage({ viewport: { width: 1000, height: 700 } })
  await page.goto(URL + '?case=client')
  await page.waitForFunction(() => [...document.querySelectorAll('.ssg-body-row[data-row-index="0"]')].some((r) => r.textContent.includes('名前1')))
  await sleep(300)
  const cell = (i, k) => page.locator(`.ssg-body-row[data-row-index="${i}"] [data-ssg-col-key="${k}"]`).first()
  const where = () => page.evaluate(() => { const a = document.activeElement; return `${a?.tagName}.${(a?.className || '').toString().split(' ')[0]}${a?.getAttribute('aria-label') ? '[' + a.getAttribute('aria-label') + ']' : ''} sel=${document.querySelector('[aria-selected="true"][data-ssg-col-key]')?.getAttribute('data-ssg-col-key')} editing=${!!document.querySelector('.ssg-cell-editor-input')}` })
  const out = []
  for (const d of [0, 120]) {
    await cell(0, 'name').dblclick(); await sleep(150)
    out.push(`d=${d} start: ${await where()}`)
    for (let i = 1; i <= 3; i++) { await page.keyboard.press('Tab'); await sleep(d); out.push(`d=${d} Tab${i}: ${await where()}`) }
    await sleep(300); out.push(`d=${d} settled: ${await where()}`)
    // 押していない状態から: email を選んで Tab
    await cell(2, 'email').click(); await sleep(150)
    await page.keyboard.press('Tab'); await sleep(200)
    out.push(`d=${d} email selected → Tab: ${await where()}`)
    await cell(1, 'id').click(); await sleep(200)
  }
  console.log(out.join('\n'))
  await browser.close()
})()
