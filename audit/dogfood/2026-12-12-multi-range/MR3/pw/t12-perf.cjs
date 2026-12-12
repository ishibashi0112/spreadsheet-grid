// 本番ビルド: 20 万行で列の範囲を 4 つ足す → バー / 集計 / Delete / コピーの時間
const { open, cellBox, ctrlClick, snapshot, colHeaderBox, visibleRowKeys } = require('./lib.cjs')
;(async () => {
  for (let run = 1; run <= 2; run++) {
    const { browser, page, logs } = await open('n=200000&multi=' + (process.argv[2] || '1'))
    const vis = await visibleRowKeys(page)
    await page.mouse.click(...Object.values(await colHeaderBox(page, 'date')))
    const timings = []
    for (const c of ['amount', 'memo', 'status']) {
      const p = await colHeaderBox(page, c)
      const t0 = Date.now()
      await ctrlClick(page, p.x, p.y)
      await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))))
      const t1 = Date.now()
      await page.waitForFunction(() => !document.querySelector('.ssg-bar--bottom')?.textContent.includes('集計中'), null, { timeout: 60000 })
      timings.push(`${c}: frame ${t1 - t0}ms, aggregates ${Date.now() - t0}ms`)
    }
    const s = await snapshot(page)
    console.log(`run${run}`, timings.join(' / '), '\n bar', s.bar)
    // コピー(列がそろう → 4 列 × 20 万行)
    let t0 = Date.now()
    await page.keyboard.press('Control+c')
    await page.waitForFunction(() => navigator.clipboard.readText().then((t) => t.length > 1000), null, { timeout: 60000, polling: 200 }).catch(() => {})
    const len = await page.evaluate(() => navigator.clipboard.readText().then((t) => [t.length, t.split('\n').length, t.split('\n')[0]]))
    console.log(` copy ${Date.now() - t0}ms`, JSON.stringify(len))
    // Delete
    t0 = Date.now()
    await page.keyboard.press('Delete')
    await page.waitForFunction(() => window.__changes.length > 0, null, { timeout: 60000 })
    await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))))
    const t1 = Date.now()
    await page.waitForFunction(() => !document.querySelector('.ssg-bar--bottom')?.textContent.includes('集計中'), null, { timeout: 60000 })
    const n = await page.evaluate(() => window.__diff().length)
    console.log(` delete ${t1 - t0}ms (bar settled ${Date.now() - t0}ms), changed cells ${n}`)
    t0 = Date.now()
    await page.keyboard.press('Control+z')
    await page.waitForFunction(() => window.__changes.length > 1, null, { timeout: 60000 })
    await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))))
    console.log(` undo ${Date.now() - t0}ms`)
    console.log(logs.filter((l) => !l.includes('vite') && !l.includes('DevTools')).join('\n'))
    await browser.close()
  }
})()
