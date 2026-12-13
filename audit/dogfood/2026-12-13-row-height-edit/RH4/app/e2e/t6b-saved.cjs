const { open, waitRows, sleep, cellLocator, cellText, logs, clearLogs, strip, active } = require('./lib.cjs')
;(async () => {
  const { browser, page, consoleMsgs } = await open('fail=0&delay=400')
  await waitRows(page)
  await sleep(300)
  await (await cellLocator(page, 3, 'name')).dblclick()
  await page.keyboard.type('X', { delay: 10 })
  const r = await page.evaluate(async () => {
    const res = window.__server.grid.current.setCellValues([{ rowKey: 4, columnKey: 'owner', value: '鈴木 一郎' }])
    const t0 = performance.now()
    const saved = await res.saved
    return { written: res.written, saved, ms: performance.now() - t0 }
  })
  console.log('draft-only setCellValues:', JSON.stringify(r))
  // 編集中の行と同じ行の別の値を、編集中の欄に書く(開いているエディタの欄)
  const r2 = await page.evaluate(async () => {
    const res = window.__server.grid.current.setCellValues([{ rowKey: 4, columnKey: 'name', value: 'AIが書いた名前' }])
    return { written: res.written, skipped: res.skipped, saved: await res.saved }
  })
  await sleep(200)
  console.log('write to open editor field:', JSON.stringify(r2), 'editor value:', await active(page), 'cell', await cellText(page, 3, 'name'))
  await page.keyboard.press('Tab')
  await sleep(100)
  console.log('after Tab: name cell', await cellText(page, 3, 'name'))
  await page.keyboard.press('Enter')
  await sleep(800)
  console.log(JSON.stringify((await logs(page, 'server')).filter((e) => e.type === 'updateRows').map((e) => e.data[0].changes)))
  await browser.close()
})()
