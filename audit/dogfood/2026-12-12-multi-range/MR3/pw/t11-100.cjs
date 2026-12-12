// 100 を超えて足す
const { open, cellBox, ctrlClick, snapshot, visibleRowKeys } = require('./lib.cjs')
;(async () => {
  const { browser, page, logs } = await open('n=200000')
  const vis = (await visibleRowKeys(page)).filter((v) => v.y > 200 && v.y < 800)
  const cols = ['date', 'dept', 'account', 'memo', 'amount', 'owner', 'status']
  const cells = []
  for (let i = 0; i < 15; i++) for (const c of cols) cells.push([vis[i].key, c])
  // 1 つ目は普通のクリック
  await page.mouse.click(...Object.values(await cellBox(page, ...cells[0])))
  const t0 = Date.now()
  const times = []
  for (let i = 1; i < 105; i++) {
    const a = Date.now()
    await ctrlClick(page, ...Object.values(await cellBox(page, ...cells[i])))
    times.push(Date.now() - a)
  }
  console.log('105 ctrl clicks total ms', Date.now() - t0, 'first10 avg', times.slice(0, 10).reduce((a, b) => a + b) / 10, 'last10 avg', times.slice(-10).reduce((a, b) => a + b) / 10)
  const s = await snapshot(page)
  console.log('ranges', s.ranges.length, 'first', JSON.stringify(s.ranges[0]), 'last', JSON.stringify(s.ranges.at(-1)))
  console.log('bar', s.bar, 'aria', s.selectedCount, 'overlays', s.overlays.length, s.overlays.filter(o=>!o.cls.includes('extra')).length)
  await page.screenshot({ path: '../shots/t11-100.png' })
  // 同じ範囲を 2 回足す(重なり) → バーの数
  await page.mouse.click(...Object.values(await cellBox(page, vis[0].key, 'amount')))
  await ctrlClick(page, ...Object.values(await cellBox(page, vis[0].key, 'amount')))
  await ctrlClick(page, ...Object.values(await cellBox(page, vis[0].key, 'amount')))
  const s2 = await snapshot(page)
  console.log('same cell 3 times', s2.ranges.length, s2.bar)
  const shade = await page.evaluate(() => [...document.querySelectorAll('[class*=ssg-selection-overlay]')].map((e) => getComputedStyle(e).backgroundColor).join(' '))
  console.log('fills', shade)
  await page.screenshot({ path: '../shots/t11-same.png', clip: { x: 600, y: 180, width: 400, height: 120 } })
  await page.keyboard.press('Control+c'); await page.waitForTimeout(200)
  console.log('copy same notice', await page.evaluate(() => [...document.querySelectorAll('.ssg-grid-notice')].map((e) => e.textContent).join()))
  console.log(logs.filter((l) => !l.includes('vite') && !l.includes('DevTools')).join('\n'))
  await browser.close()
})()
