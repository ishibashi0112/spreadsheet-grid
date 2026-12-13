const { open, waitRows, sleep, cellLocator, active } = require('./lib.cjs')
;(async () => {
  const { browser, page } = await open('fail=0&delay=300')
  await waitRows(page)
  await sleep(300)
  const out = []
  for (let n = 1; n <= 7; n++) {
    await (await cellLocator(page, 1, 'name')).dblclick()
    await sleep(150)
    // 1 回の evaluate の外で、待たずに続けて押す
    for (let i = 0; i < n; i++) await page.keyboard.press('Tab')
    await sleep(300)
    out.push(`n=${n} → ${(await active(page)).replace(/^.*?(\S+) を編集.*$/, '$1')}`)
    await page.keyboard.press('Escape'); await sleep(200)
  }
  // 選択の欄から始めて
  for (let n = 1; n <= 3; n++) {
    await (await cellLocator(page, 1, 'creditLimit')).dblclick()
    await sleep(150)
    for (let i = 0; i < n; i++) await page.keyboard.press('Shift+Tab')
    await sleep(300)
    out.push(`from credit Shift+Tab n=${n} → ${(await active(page)).replace(/^.*?(\S+) を編集.*$/, '$1')}`)
    await page.keyboard.press('Escape'); await sleep(200)
  }
  console.log(out.join('\n'))
  await browser.close()
})()
