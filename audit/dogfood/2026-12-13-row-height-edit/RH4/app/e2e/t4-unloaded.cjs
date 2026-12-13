// serverSide: 未ロードの行が見えている間の編集・編集中に遠くへスクロールして戻る
const { open, waitRows, sleep, cellLocator, cellText, logs, clearLogs, strip, active } = require('./lib.cjs')
const dump = async (page, label) => {
  const L = await logs(page, 'server')
  console.log(`--- ${label}`)
  for (const e of L) console.log(' ', e.seq, e.type, JSON.stringify(e.data).slice(0, 200))
}
;(async () => {
  const { browser, page, consoleMsgs } = await open('fail=0&delay=800')
  await waitRows(page)
  await sleep(300)
  // A: 編集中に遠くへ(50,000 行目)スクロールして戻る
  await (await cellLocator(page, 3, 'name')).dblclick()
  await page.keyboard.press('Control+A')
  await page.keyboard.type('株式会社遠くへ', { delay: 10 })
  await page.keyboard.press('Tab')
  await page.keyboard.type('トオク', { delay: 10 })
  await page.evaluate(() => window.__server.grid.current.scrollToRow(50000))
  await sleep(150)
  console.log('A mid: strip', JSON.stringify(await strip(page)), 'active', await active(page))
  await page.screenshot({ path: '/tmp/dogfood-rh/RH4/shots/t4-far-loading.png' })
  await sleep(1500)
  await page.screenshot({ path: '/tmp/dogfood-rh/RH4/shots/t4-far.png' })
  console.log('A far: strip', JSON.stringify(await strip(page)), 'active', await active(page))
  // さらに遠くへ(キャッシュを追い出す)
  for (const r of [70000, 90000, 30000, 10000]) {
    await page.evaluate((r) => window.__server.grid.current.scrollToRow(r), r)
    await sleep(1200)
  }
  await page.evaluate(() => window.__server.grid.current.scrollToRow(0))
  await sleep(1500)
  console.log('A back: strip', JSON.stringify(await strip(page)), 'name', await cellText(page, 3, 'name'), 'kana', await cellText(page, 3, 'kana'), 'active', await active(page))
  await page.screenshot({ path: '/tmp/dogfood-rh/RH4/shots/t4-back.png' })
  await page.keyboard.press('Enter')
  await sleep(1300)
  await dump(page, 'A')
  await clearLogs(page)

  // B: 未ロードの行(スケルトン)をダブルクリック / F2 / 打ち始め
  await page.evaluate(() => { window.__srv.minDelay = 3000; window.__srv.maxDelay = 3000 })
  await page.evaluate(() => window.__server.grid.current.scrollToRow(60000))
  await sleep(300)
  const sk = await page.evaluate(() => {
    const r = document.querySelector('.ssg-body-row[data-row-index="60002"]')
    return r ? r.outerHTML.slice(0, 600) : null
  })
  console.log('B skeleton row html:', sk)
  const target = page.locator('.ssg-body-row[data-row-index="60002"] [data-ssg-col-key="name"]').first()
  if (await target.count()) {
    await target.dblclick()
    await sleep(100)
    console.log('B after dblclick skeleton: strip', JSON.stringify(await strip(page)), 'active', await active(page))
    await page.keyboard.type('アイウ')
    await sleep(100)
    console.log('B after type: strip', JSON.stringify(await strip(page)), 'active', await active(page))
    await page.keyboard.press('F2')
    console.log('B after F2: strip', JSON.stringify(await strip(page)), 'active', await active(page))
  }
  await sleep(3500)
  console.log('B loaded: name', await cellText(page, 60002, 'name'), 'strip', JSON.stringify(await strip(page)), 'active', await active(page))
  await page.screenshot({ path: '/tmp/dogfood-rh/RH4/shots/t4-skeleton-after.png' })
  await dump(page, 'B')
  console.log(consoleMsgs.filter((m) => !m.includes('vite') && !m.includes('DevTools')).join('\n'))
  await browser.close()
})()
