// 見出しのフィルター欄を消した後の Ctrl+Z(表の履歴が空のとき / 表の外にフォーカスがあるとき)
const { open, settle } = require('./lib.cjs')
;(async () => {
  const [url, label, mode] = process.argv.slice(2)
  const { browser, page, consoleLog } = await open(url, { width: 1400, height: 900 })
  await page.goto(url)
  const cellOf = (key, n) => page.locator(`[role=row]:not(.ssg-pinned-row):not(.ssg-total-row) .ssg-body-cell[data-ssg-col-key="${key}"]`).nth(n)
  await cellOf('temp', 3).waitFor({ timeout: 180000 }); await settle(page, 5)
  const top = async () => (await page.locator('.ssg-bar--top').innerText()).replace(/\s+/g, ' ').slice(0, 50)
  const inp = page.locator('input[aria-label="温度 ℃ のフィルター"]')
  const focus = () => page.evaluate(() => { const a = document.activeElement; return a ? a.tagName + '.' + String(a.className).split(' ')[0] : 'none' })
  const log = async (s) => console.log(label, mode, s, '|', await top(), '| input=', JSON.stringify(await inp.inputValue()), '| focus=', await focus())
  await inp.click(); await page.keyboard.type('>40'); await page.keyboard.press('Enter'); await page.waitForTimeout(1500); await log('applied')
  await inp.click(); await page.keyboard.press('Control+a'); await page.keyboard.press('Backspace'); await page.keyboard.press('Enter'); await page.keyboard.press('Escape'); await page.waitForTimeout(1500); await log('cleared')
  if (mode === 'grid-empty') {
    const b = await cellOf('humidity', 2).boundingBox(); await page.mouse.click(b.x + 5, b.y + 5); await page.waitForTimeout(300)
  } else if (mode === 'grid-after-edit') {
    const b = await cellOf('humidity', 2).boundingBox(); await page.mouse.click(b.x + 5, b.y + 5)
    await page.keyboard.type('77'); await page.keyboard.press('Enter'); await page.waitForTimeout(500)
    await page.keyboard.press('Control+z'); await page.waitForTimeout(1500); await log('1st Ctrl+Z (undo edit)')
  } else if (mode === 'checkbox') {
    await page.locator('label:has-text("ライブ更新") input').focus()
  } else if (mode === 'body') {
    await page.locator('h1, header, .toolbar, body').first().click({ position: { x: 5, y: 5 } }).catch(() => {}); await page.evaluate(() => document.activeElement?.blur())
  }
  await log('before Ctrl+Z')
  await page.keyboard.press('Control+z'); await page.waitForTimeout(2000); await log('after Ctrl+Z')
  await page.keyboard.press('Control+Shift+z'); await page.waitForTimeout(2000); await log('after Ctrl+Shift+Z')
  console.log(label, 'console', consoleLog.filter((l) => !/DevTools/.test(l)).slice(0, 10))
  await browser.close()
})()
