// 行の編集で Tab を速く続けて押したとき、押した数だけ欄が進むか
const { open, waitRows, sleep, cellLocator, active } = require('./lib.cjs')
;(async () => {
  const { browser, page, consoleMsgs } = await open('fail=0&delay=300')
  await waitRows(page)
  await sleep(300)
  const order = ['name', 'kana', 'prefecture', 'rank', 'creditLimit', 'balance', 'email', 'owner', 'contractDate', 'note']
  const results = []
  for (const delay of [0, 0, 20, 50, 100]) {
    for (const n of [3, 6]) {
      await (await cellLocator(page, 1, 'name')).dblclick()
      await sleep(150)
      for (let i = 0; i < n; i++) { await page.keyboard.press('Tab'); if (delay) await sleep(delay) }
      await sleep(300)
      const a = await active(page)
      results.push(`delay=${delay} n=${n} expected=${order[n]} actual=${a.replace(/^.*?(\S+) を編集.*$/, '$1')}`)
      await page.keyboard.press('Escape'); await sleep(200)
    }
  }
  console.log(results.join('\n'))
  console.log(consoleMsgs.filter((m) => !/vite|DevTools/.test(m)).join('\n'))
  await browser.close()
})()
