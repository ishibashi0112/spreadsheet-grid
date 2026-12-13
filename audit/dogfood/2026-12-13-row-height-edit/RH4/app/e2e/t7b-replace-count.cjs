const { open, sleep, cellLocator, cellText, logs, clearLogs, strip, active } = require('./lib.cjs')
const notice = (page) => page.evaluate(() => [...document.querySelectorAll('.ssg-grid-notice, .ssg-find-bar [role="status"], .ssg-find-bar [aria-live]')].map((n) => n.textContent).filter(Boolean).join(' | '))
;(async () => {
  const { browser, page, consoleMsgs } = await open('', 'client')
  await page.waitForSelector('.ssg-body-row[data-row-index="0"]')
  await sleep(500)
  // ハンドルで: info1 → 空
  const res = await page.evaluate(async () => {
    const g = window.__client.grid.current
    g.openFind({ query: 'info1', replace: true })
    await new Promise((r) => setTimeout(r, 600))
    return await g.replaceAll('')
  })
  await sleep(500)
  const rc = (await logs(page, 'client')).filter((e) => e.type === 'rowsChange').map((e) => e.data.changedCount)
  console.log('handle replaceAll:', JSON.stringify(res), 'rowsChange changedCount', JSON.stringify(rc), 'notice', await notice(page))
  await page.screenshot({ path: '/tmp/dogfood-rh/RH4/shots/t7b-count.png' })
  // 置換 1 件ずつ(replaceNext)で検査に掛かるとき
  await page.evaluate(() => window.__client.grid.current.undo())
  await sleep(300)
  await clearLogs(page)
  const res2 = await page.evaluate(async () => {
    const g = window.__client.grid.current
    g.closeFind()
    g.openFind({ query: 'info1@', replace: true })
    await new Promise((r) => setTimeout(r, 600))
    return g.replaceNext('@')
  })
  await sleep(500)
  console.log('replaceNext invalid:', JSON.stringify(res2), 'notice', await notice(page), 'rowsChange', (await logs(page, 'client')).filter((e) => e.type === 'rowsChange').length)
  await page.screenshot({ path: '/tmp/dogfood-rh/RH4/shots/t7b-next.png' })
  // R3: 検査に通らない下書きの行を編集中に、すべて置換
  await page.evaluate(() => window.__client.grid.current.closeFind())
  await clearLogs(page)
  await (await cellLocator(page, 4, 'name')).dblclick()
  await page.keyboard.press('Control+A')
  await page.keyboard.press('Delete')
  await page.keyboard.press('Enter') // 保存しようとして検査のエラー
  await sleep(300)
  console.log('R3 strip', JSON.stringify(await strip(page)), 'active', await active(page))
  const res3 = await page.evaluate(async () => {
    const g = window.__client.grid.current
    g.openFind({ query: 'カブシキガイシャ', replace: true })
    await new Promise((r) => setTimeout(r, 600))
    return await g.replaceAll('カ)')
  })
  await sleep(500)
  console.log('R3 replaceAll', JSON.stringify(res3), 'notice', await notice(page), 'strip', JSON.stringify(await strip(page)))
  const r5 = await page.evaluate(() => window.__client.rows().find((r) => r.id === 5))
  console.log('R3 rows id5', r5.name, r5.kana, 'cell kana', await cellText(page, 4, 'kana'), 'cell name', await cellText(page, 4, 'name'))
  for (const e of await logs(page, 'client')) if (e.type !== 'findChange') console.log(' ', e.type, JSON.stringify(e.data).slice(0, 200))
  await page.screenshot({ path: '/tmp/dogfood-rh/RH4/shots/t7b-r3.png' })
  console.log(consoleMsgs.filter((m) => !m.includes('vite') && !m.includes('DevTools')).join('\n'))
  await browser.close()
})()
