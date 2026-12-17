const { open, sleep, waitLoaded, serverLog, cellBox } = require('./lib.cjs')
;(async () => {
  const { browser, page, consoleMsgs } = await open()
  const out = {}
  try {
    await waitLoaded(page)
    await sleep(500)
    // 取り直しを長くする
    await page.evaluate(() => { window.__serverConfig.minDelay = 2500; window.__serverConfig.maxDelay = 2500 })
    const before = await page.evaluate(() => window.__grid.current.getExportData({ rows: { start: 0, count: 3 }, includeRowKeys: true }))
    out.before = before.rows.map((r) => r.slice(0, 3))
    const logLen0 = (await serverLog(page)).length
    // セルを選んでおく(2 行目の会社名)
    const b = await cellBox(page, 2, 'name')
    await page.mouse.click(b.x + 20, b.y + b.height / 2)
    await sleep(200)
    await page.click('[data-testid="refresh"]')
    await sleep(300)
    out.during = await page.evaluate(() => ({
      refetching: !!document.querySelector('.ssg-root--refetching'),
      ariaBusy: document.querySelector('[role="grid"],[role="treegrid"]')?.getAttribute('aria-busy'),
      bar: !!document.querySelector('.ssg-refetch-bar'),
      counts: window.__grid.current.getRowCounts(),
      rows: document.querySelectorAll('.ssg-body-row[data-row-key]').length,
    }))
    // 編集を試す: 文字を打つ / Delete / ダブルクリック / Ctrl+V
    await page.keyboard.type('X')
    await sleep(150)
    out.editorAfterType = await page.evaluate(() => !!document.querySelector('.ssg-cell-editor, .ssg-editor, input.ssg-cell-input, [class*="editor"] input'))
    await page.keyboard.press('Escape')
    await page.keyboard.press('Delete')
    await sleep(100)
    await page.evaluate(() => navigator.clipboard.writeText('貼り付けテスト'))
    await page.keyboard.press('Control+V')
    await sleep(100)
    await page.mouse.dblclick(b.x + 20, b.y + b.height / 2)
    await sleep(200)
    out.editorAfterDbl = await page.evaluate(() => document.activeElement?.tagName + '.' + document.activeElement?.className)
    await page.keyboard.press('Escape')
    // ドラッグ中に下へスクロール(読んでいないところへ)
    const scroller = await page.evaluate(() => {
      const el = [...document.querySelectorAll('.ssg-root *')].find((e) => e.scrollHeight > e.clientHeight + 1000 && getComputedStyle(e).overflowY !== 'visible')
      if (!el) return null
      el.scrollTop = 40 * 3000
      return { cls: el.className, top: el.scrollTop }
    })
    out.scroller = scroller
    await sleep(400)
    out.duringScroll = await page.evaluate(() => ({
      refetching: !!document.querySelector('.ssg-root--refetching'),
      firstKeys: [...document.querySelectorAll('.ssg-body-row[data-row-key]')].slice(0, 3).map((e) => e.getAttribute('data-row-key')),
      skeleton: document.querySelectorAll('.ssg-skeleton, [class*="skeleton"]').length,
    }))
    await page.screenshot({ path: '/tmp/dogfood/P4/shots/10-refetch-scroll.png' })
    await waitLoaded(page, 20000)
    await sleep(3500)
    await waitLoaded(page, 20000)
    out.after = await page.evaluate(() => ({
      refetching: !!document.querySelector('.ssg-root--refetching'),
      firstKeys: [...document.querySelectorAll('.ssg-body-row[data-row-key]')].slice(0, 3).map((e) => e.getAttribute('data-row-key')),
      counts: window.__grid.current.getRowCounts(),
    }))
    const log = (await serverLog(page)).slice(logLen0)
    out.log = log.map((e) => `${e.type} ${e.startIndex ?? ''}-${e.endIndex ?? ''} ${e.result ?? 'pending'} ${e.rows ? JSON.stringify(e.rows) : ''}`)
    const after2 = await page.evaluate(() => window.__grid.current.getExportData({ rows: { start: 0, count: 3 }, includeRowKeys: true }))
    out.afterTop = after2.rows.map((r) => r.slice(0, 3))
    await page.screenshot({ path: '/tmp/dogfood/P4/shots/11-after-refetch.png' })
  } catch (e) { out.error = String(e.stack || e) }
  out.console = consoleMsgs.filter((m) => !m.includes('[vite]') && !m.includes('React DevTools'))
  console.log(JSON.stringify(out, null, 1))
  await browser.close()
})()
