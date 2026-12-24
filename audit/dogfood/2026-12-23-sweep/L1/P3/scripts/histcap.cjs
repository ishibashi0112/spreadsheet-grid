// 1 セルの編集を続けたときの GC 後のヒープ(履歴に上限があるか)
const { open, heap, settle } = require('./lib.cjs')
;(async () => {
  const [url, label, total] = process.argv.slice(2)
  const { browser, page, cdp } = await open(url, { width: 1400, height: 900 })
  await page.goto(url)
  const cellOf = (key, n) => page.locator(`[role=row]:not(.ssg-pinned-row):not(.ssg-total-row) .ssg-body-cell[data-ssg-col-key="${key}"]`).nth(n)
  await cellOf('temp', 3).waitFor({ timeout: 180000 }); await settle(page, 5); await page.waitForTimeout(1000)
  const out = [[0, +((await heap(cdp)) / 1e6).toFixed(0)]]
  const c = await cellOf('humidity', 2).boundingBox(); await page.mouse.click(c.x + 5, c.y + 5)
  for (let k = 1; k <= Number(total); k++) {
    await page.keyboard.type(String(10 + (k % 80))); await page.keyboard.press('Enter'); await page.keyboard.press('ArrowUp'); await settle(page, 1)
    if (k % 50 === 0) out.push([k, +((await heap(cdp)) / 1e6).toFixed(0)])
  }
  let undos = 0
  while (undos < 400 && !(await page.locator('button:has-text("元に戻す")').isDisabled())) { await page.keyboard.press('Control+z'); undos++ }
  console.log(label, JSON.stringify({ heapByEdits: out, undoAvailable: undos }))
  await browser.close()
})().catch((e) => { console.error('FAIL', e.message); process.exit(1) })
