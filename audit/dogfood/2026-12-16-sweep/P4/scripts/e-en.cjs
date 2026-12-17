const { open, sleep, waitLoaded, serverLog, cellBox } = require('./lib.cjs')
const CJK = /[\u3000-\u303f\u3040-\u30ff\u4e00-\u9fff\uff00-\uffef]/
;(async () => {
  const { browser, page, consoleMsgs } = await open()
  const out = { jp: {} }
  const chrome = async (label) => {
    const found = await page.evaluate((src) => {
      const re = new RegExp(src)
      const res = []
      const walk = (el) => {
        if (el.matches?.('.ssg-body-row, [data-testid="logs"], [data-testid="panel"], [data-testid="agent-logs"], .ssg-ask-examples')) return
        for (const n of el.childNodes) {
          if (n.nodeType === 3 && re.test(n.textContent)) res.push((n.parentElement.className || n.parentElement.tagName) + ' :: ' + n.textContent.trim().slice(0, 60))
          else if (n.nodeType === 1) walk(n)
        }
        for (const a of ['aria-label', 'title', 'placeholder']) { const v = el.getAttribute?.(a); if (v && re.test(v)) res.push(`[${a}] ${el.className} :: ${v.slice(0, 60)}`) }
      }
      walk(document.body)
      return [...new Set(res)]
    }, CJK.source)
    out.jp[label] = found
  }
  try {
    await waitLoaded(page)
    await page.click('[data-testid="lang-en"]')
    await sleep(800)
    await chrome('base')
    await page.screenshot({ path: '/tmp/dogfood/P4/shots/70-en.png' })
    // 右クリック
    const b = await cellBox(page, 3, 'prefecture')
    await page.mouse.click(b.x + 20, b.y + b.height / 2, { button: 'right' }); await sleep(300)
    await chrome('menu')
    await page.screenshot({ path: '/tmp/dogfood/P4/shots/71-en-menu.png' })
    await page.keyboard.press('Escape'); await sleep(100)
    // 検索バー
    await page.mouse.click(b.x + 20, b.y + b.height / 2); await page.keyboard.press('Control+f'); await sleep(200)
    await page.keyboard.type('Tok'); await sleep(500)
    await chrome('find')
    await page.keyboard.press('Escape')
    // 詳細フィルター
    await page.click('[data-testid="adv"]'); await sleep(800)
    await chrome('advanced')
    await page.screenshot({ path: '/tmp/dogfood/P4/shots/72-en-adv.png' })
    await page.keyboard.press('Escape'); await sleep(300)
    // 保存の失敗と取得の失敗
    await page.click('[data-testid="fail-saves"]')
    await page.evaluate(() => { window.__serverConfig.saveDelay = [300, 300] })
    const c = await cellBox(page, 2, 'city')
    await page.mouse.click(c.x + 20, c.y + c.height / 2); await page.keyboard.type('Zcity'); await page.keyboard.press('Enter'); await sleep(900)
    await chrome('saveFail')
    await page.click('[data-testid="fail-reads"]')
    await page.evaluate(() => { document.querySelector('.ssg-scroll-container').scrollTop = 36 * 3000 })
    await sleep(2500)
    await chrome('loadFail')
    await page.screenshot({ path: '/tmp/dogfood/P4/shots/73-en-errors.png' })
    await page.click('[data-testid="fail-reads"]'); await page.click('[data-testid="retry"]'); await sleep(2000)
    // 取り直し中(keep)
    await page.evaluate(() => { window.__serverConfig.minDelay = 2000; window.__serverConfig.maxDelay = 2000 })
    await page.click('[data-testid="refresh"]'); await sleep(300)
    await chrome('refetch')
    await sleep(2500)
    // 列メニュー
    await page.locator('[role="columnheader"][data-ssg-col-key="name"]').first().hover()
    const menuBtn = page.locator('[role="columnheader"][data-ssg-col-key="name"] button').last()
    await menuBtn.click(); await sleep(300)
    await chrome('colMenu')
    await page.screenshot({ path: '/tmp/dogfood/P4/shots/74-en-colmenu.png' })
    await page.keyboard.press('Escape')
  } catch (e) { out.error = String(e.stack || e) }
  out.console = consoleMsgs.filter((m) => !m.includes('[vite]') && !m.includes('React DevTools') && !m.includes('find の replace'))
  console.log(JSON.stringify(out, null, 1))
  await browser.close()
})()
