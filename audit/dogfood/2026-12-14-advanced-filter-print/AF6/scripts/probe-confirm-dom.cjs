const { chromium } = require('playwright')
;(async () => {
  const browser = await chromium.launch()
  const page = await browser.newPage({ viewport: { width: 1400, height: 800 } })
  await page.goto(`${process.argv[2]}/?view=adv&rows=6000`)
  await page.waitForSelector('.ssg-root'); await page.waitForTimeout(800)
  const p = page.evaluate(() => window.__grid.print())
  await page.waitForTimeout(600)
  console.log(await page.evaluate(() => {
    const el = [...document.querySelectorAll('*')].find((e) => e.childElementCount === 0 && e.textContent === '印刷の確認')
    const chain = []
    for (let x = el; x && x !== document.body; x = x.parentElement) chain.push(`${x.tagName.toLowerCase()}.${String(x.className).split(' ')[0]} role=${x.getAttribute('role')} aria-modal=${x.getAttribute('aria-modal')} labelledby=${x.getAttribute('aria-labelledby')} label=${x.getAttribute('aria-label')}`)
    return chain.join('\n')
  }))
  const snap = await page.accessibility?.snapshot?.().catch(() => null)
  const ax = await page.locator('body').ariaSnapshot()
  console.log(ax.split('\n').filter((l) => /dialog|印刷|やめる/.test(l)).slice(0, 10).join('\n'))
  // Tab で外へ出るか
  const seq = []
  for (let i = 0; i < 4; i++) { await page.keyboard.press('Tab'); seq.push(await page.evaluate(() => document.activeElement.textContent.trim().slice(0, 10) || document.activeElement.tagName)) }
  console.log('tab seq', seq)
  await page.keyboard.press('Escape')
  console.log(await p)
  await browser.close()
})()
