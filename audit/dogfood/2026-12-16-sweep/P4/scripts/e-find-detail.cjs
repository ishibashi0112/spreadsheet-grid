const { open, sleep, waitLoaded, serverLog, cellBox } = require('./lib.cjs')
;(async () => {
  const { browser, page, consoleMsgs } = await open()
  const out = {}
  try {
    await waitLoaded(page)
    await sleep(500)
    const b = await cellBox(page, 1, 'name')
    await page.mouse.click(b.x + 20, b.y + b.height / 2)
    await page.keyboard.press('Control+f')
    await sleep(300)
    out.findBar = await page.evaluate(() => { const f = document.querySelector('.ssg-find-bar'); return f ? { text: f.textContent, buttons: [...f.querySelectorAll('button')].map((x) => x.getAttribute('aria-label') || x.textContent) } : null })
    await page.keyboard.type('yamada')
    await page.keyboard.press('Control+a')
    await page.keyboard.insertText('山田')
    await sleep(800)
    out.findCount = await page.evaluate(() => document.querySelector('.ssg-find-bar')?.textContent)
    await page.keyboard.press('Enter'); await sleep(200)
    out.findActive = await page.evaluate(() => document.querySelector('.ssg-bar--bottom')?.textContent)
    await page.keyboard.press('Control+h'); await sleep(200)
    out.afterCtrlH = await page.evaluate(() => document.querySelector('.ssg-find-bar')?.textContent)
    await page.screenshot({ path: '/tmp/dogfood/P4/shots/40-find.png' })
    await page.keyboard.press('Escape'); await sleep(200)
    // 展開行
    await page.locator('.ssg-body-row[data-row-key="2"] [data-ssg-col-key="__ssg_detail_toggle__"] button, .ssg-body-row[data-row-key="2"] [data-ssg-col-key="__ssg_detail_toggle__"]').first().click()
    await sleep(1500)
    out.detail = await page.evaluate(() => ({ bands: document.querySelectorAll('[data-ssg-detail]').length, hist: document.querySelector('[data-testid="history"]')?.textContent?.slice(0, 80), expanded: window.__grid.current.getExpandedDetailRowKeys?.() }))
    await page.screenshot({ path: '/tmp/dogfood/P4/shots/41-detail.png' })
    // カードの中の入力欄へ Tab
    const inp = page.locator('[aria-label="detail-memo"]').first()
    out.memoCount = await inp.count()
    if (out.memoCount) {
      await inp.click(); await page.keyboard.type('abc 日本'); await sleep(100)
      out.memoVal = await inp.inputValue()
      out.memoLog = (await serverLog(page)).filter((e) => e.type === 'updateRows').length
    }
    // 並べ替えを変える → 閉じる
    await page.evaluate(() => window.__grid.current.applyState({ sort: [{ columnKey: 'rank', direction: 'asc' }] }))
    await sleep(2500)
    await waitLoaded(page)
    out.detailAfterSort = await page.evaluate(() => ({ bands: document.querySelectorAll('[data-ssg-detail]').length, expanded: window.__grid.current.getExpandedDetailRowKeys?.() }))
  } catch (e) { out.error = String(e.stack || e) }
  out.console = consoleMsgs.filter((m) => !m.includes('[vite]') && !m.includes('React DevTools') && !m.includes('find の replace'))
  console.log(JSON.stringify(out, null, 1))
  await browser.close()
})()
