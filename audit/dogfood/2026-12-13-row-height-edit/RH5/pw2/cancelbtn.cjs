const { open, cellBox, installHelpers, events, activeInfo } = require('../pw/lib.cjs')
;(async () => {
  const url = process.argv[2] ?? 'http://localhost:5805/?rows=signal&fail=0'
  const { browser, page } = await open(url)
  await installHelpers(page)
  await page.evaluate(() => window.__snap())
  for (const key of ['Enter', ' ']) {
    const b = await cellBox(page, 2, 'inspector'); await page.mouse.dblclick(b.x, b.y); await page.waitForTimeout(150)
    await page.keyboard.press('Control+A'); await page.keyboard.type('X' + key.trim())
    for (let i = 0; i < 3; i++) { await page.keyboard.press('Tab'); await page.waitForTimeout(80) }
    const f = await activeInfo(page)
    const n0 = await page.evaluate(() => window.__evCount())
    await page.keyboard.press(key); await page.waitForTimeout(250)
    console.log(JSON.stringify(key), 'focus', f, '->', JSON.stringify((await events(page, n0)).map((e) => e.type + ':' + (e.reason ?? '') + ':' + (e.changed ?? ''))), 'diff', JSON.stringify(await page.evaluate(() => window.__diff())), 'focus after', await activeInfo(page))
  }
  await browser.close()
})()
