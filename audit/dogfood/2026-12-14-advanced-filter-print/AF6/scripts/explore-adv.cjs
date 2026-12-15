const { chromium } = require('playwright')
const dump = (page) => page.evaluate(() => {
  const out = []
  for (const root of document.querySelectorAll('[role="dialog"]')) for (const el of root.querySelectorAll('input,button,select,[role="group"],[role="listbox"],[role="option"],[role="checkbox"]')) {
    out.push(`${el.tagName} role=${el.getAttribute('role')} name=${el.getAttribute('aria-label') ?? ''} type=${el.getAttribute('type')??''} pressed=${el.getAttribute('aria-pressed')??''} text=${(el.textContent||'').trim().slice(0,40)} cls=${(el.className||'').toString().slice(0,50)}`)
  }
  return out.join('\n')
})
;(async () => {
  const browser = await chromium.launch()
  const page = await browser.newPage({ viewport: { width: 1400, height: 800 } })
  page.on('console', (m) => { if (m.type() !== 'debug') console.log('[console]', m.type(), m.text().slice(0, 300)) })
  page.on('pageerror', (e) => console.log('[pageerror]', e.message))
  await page.goto('http://localhost:5816/?view=adv')
  await page.waitForTimeout(1200)
  await page.getByRole('button', { name: '詳細フィルター' }).click()
  await page.waitForTimeout(800)
  console.log('active:', await page.evaluate(() => { const a = document.activeElement; return a.tagName + ' ' + a.getAttribute('aria-label') + ' ' + a.className }))
  console.log(await dump(page))
  await page.screenshot({ path: 'out/adv-open.png' })
  await page.getByRole('button', { name: '+ 条件' }).click()
  await page.waitForTimeout(500)
  console.log('--- after +条件')
  console.log(await dump(page))
  console.log('active:', await page.evaluate(() => { const a = document.activeElement; return a.tagName + ' ' + a.getAttribute('aria-label') + ' ' + a.className }))
  await page.screenshot({ path: 'out/adv-cond.png' })
  await browser.close()
})()
