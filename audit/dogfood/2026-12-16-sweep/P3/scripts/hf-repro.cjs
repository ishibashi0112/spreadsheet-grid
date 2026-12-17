// 見出しのフィルター欄を消した後に、条件が戻ってくるか
const { open, settle } = require('./lib.cjs')
;(async () => {
  const [url, label, mode] = process.argv.slice(2)
  const { browser, page, consoleLog } = await open(url, { width: 1400, height: 900 })
  await page.goto(url)
  const cellOf = (key, n) => page.locator(`[role=row]:not(.ssg-pinned-row):not(.ssg-total-row) .ssg-body-cell[data-ssg-col-key="${key}"]`).nth(n)
  await cellOf('temp', 3).waitFor({ timeout: 180000 }); await settle(page, 5)
  const top = async () => (await page.locator('.ssg-bar--top').innerText()).replace(/\s+/g, ' ').slice(0, 60)
  const inp = page.locator('input[aria-label="温度 ℃ のフィルター"]')
  const log = async (s) => console.log(label, s, '|', await top(), '| input=', JSON.stringify(await inp.inputValue()))
  await inp.click(); await page.keyboard.type('>40'); await page.keyboard.press('Enter'); await page.waitForTimeout(1500); await log('applied')
  await inp.click(); await page.keyboard.press('Control+a'); await page.keyboard.press('Backspace')
  if (mode !== 'noenter') await page.keyboard.press('Enter')
  await page.waitForTimeout(100); await log('after clear (before Esc)')
  await page.keyboard.press('Escape'); await page.waitForTimeout(1500); await log('after Esc')
  if (mode === 'group' || mode === 'noenter') {
    await page.locator('label:has-text("グループ化") input').check(); await page.waitForTimeout(6000); await log('after group on')
    await page.locator('label:has-text("グループ化") input').uncheck(); await page.waitForTimeout(6000); await log('after group off')
  }
  // 表のセルを押す
  const b = await cellOf('humidity', 2).boundingBox(); await page.mouse.click(b.x + 5, b.y + 5); await page.waitForTimeout(800); await log('after cell click')
  await page.keyboard.type('77'); await page.keyboard.press('Enter'); await page.waitForTimeout(800); await log('after edit')
  await page.locator('button:has-text("元に戻す")').click(); await page.waitForTimeout(800); await log('after undo')
  await page.locator('button:has-text("やり直す")').click(); await page.waitForTimeout(800); await log('after redo')
  console.log(label, 'console', consoleLog.filter((l) => !/DevTools/.test(l)).slice(0, 10))
  await browser.close()
})()
