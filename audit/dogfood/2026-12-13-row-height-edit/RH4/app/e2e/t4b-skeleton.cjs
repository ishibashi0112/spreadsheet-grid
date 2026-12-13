const { open, waitRows, sleep, cellLocator, cellText, logs, clearLogs, strip, active } = require('./lib.cjs')
;(async () => {
  const { browser, page, consoleMsgs } = await open('fail=0&delay=3000')
  await page.waitForSelector('.ssg-body-row[data-row-index="0"]')
  await sleep(200)
  const html = await page.evaluate(() => document.querySelector('.ssg-body-row[data-pane="center"][data-row-index="2"], .ssg-body-row[data-row-index="2"]:not([data-pane="left"])')?.outerHTML.slice(0, 800))
  console.log(html)
  // 未ロードの行のセルの位置をクリックして F2 / 打ち始め
  const box = await page.evaluate(() => {
    const r = [...document.querySelectorAll('.ssg-body-row[data-row-index="2"]')].pop()
    const cells = r.querySelectorAll('[role="gridcell"]')
    const c = cells[1]
    const b = c.getBoundingClientRect()
    return { x: b.x + 20, y: b.y + b.height / 2 }
  })
  await page.mouse.dblclick(box.x, box.y)
  await sleep(100)
  console.log('dblclick skeleton: strip', JSON.stringify(await strip(page)), 'active', await active(page))
  await page.keyboard.press('F2')
  await sleep(100)
  console.log('F2 skeleton: strip', JSON.stringify(await strip(page)), 'active', await active(page))
  await page.keyboard.type('アイウ')
  await sleep(100)
  console.log('type skeleton: strip', JSON.stringify(await strip(page)), 'active', await active(page))
  await sleep(3500)
  console.log('loaded: strip', JSON.stringify(await strip(page)), 'active', await active(page), 'cell', await cellText(page, 2, 'name'))
  console.log(JSON.stringify((await logs(page, 'server')).map((e) => [e.type, JSON.stringify(e.data).slice(0, 120)])))
  // 未ロードの行の間に、上の読み込んだ行を編集 → 下の行は読み込み中
  await page.evaluate(() => { window.__srv.minDelay = 300; window.__srv.maxDelay = 300 })
  console.log(consoleMsgs.filter((m) => !m.includes('vite') && !m.includes('DevTools')).join('\n'))
  await browser.close()
})()
