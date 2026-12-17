const { open, sleep, waitLoaded, serverLog, cellBox } = require('./lib.cjs')
;(async () => {
  const { browser, page, consoleMsgs } = await open()
  const out = {}
  const click = async (r, c, mods = []) => {
    const b = await cellBox(page, r, c)
    for (const m of mods) await page.keyboard.down(m)
    await page.mouse.click(b.x + 20, b.y + b.height / 2)
    for (const m of mods) await page.keyboard.up(m)
    await sleep(80)
  }
  const text = (r, c) => page.evaluate(([r, c]) => document.querySelector(`.ssg-body-row[data-row-key="${r}"] [data-ssg-col-key="${c}"]`)?.textContent ?? null, [r, c])
  const bottom = () => page.evaluate(() => document.querySelector('.ssg-bar--bottom')?.textContent)
  const newLog = async (n) => (await serverLog(page)).slice(n).filter((e) => e.type === 'updateRows').map((e) => JSON.stringify(e.rows))
  try {
    await waitLoaded(page)
    await sleep(500)
    await page.evaluate(() => { window.__serverConfig.saveDelay = [200, 200] })
    let n = (await serverLog(page)).length
    // 1. 複数の範囲 + Delete
    await click(1, 'city'); await click(3, 'city', ['Shift']); await click(5, 'status', ['Control'])
    out.multiBar = await bottom()
    out.ranges = await page.evaluate(() => window.__grid.current.getSelectionRanges())
    await page.keyboard.press('Delete')
    await sleep(600)
    out.del = { log: await newLog(n), city1: await text(1, 'city'), city3: await text(3, 'city'), status5: await text(5, 'status') }
    // 2. Ctrl+D
    n = (await serverLog(page)).length
    await click(5, 'salesRep'); await click(8, 'salesRep', ['Shift'])
    const src = await text(5, 'salesRep')
    await page.keyboard.press('Control+d')
    await sleep(600)
    out.ctrlD = { src, log: await newLog(n), r6: await text(6, 'salesRep'), r8: await text(8, 'salesRep') }
    // 3. コピー → 貼り付け
    n = (await serverLog(page)).length
    await click(2, 'name'); await page.keyboard.press('Control+c'); await sleep(100)
    await click(10, 'name'); await page.keyboard.press('Control+v'); await sleep(600)
    out.paste = { log: await newLog(n), r10: await text(10, 'name') }
    // 4. 切り取り → 貼り付け
    n = (await serverLog(page)).length
    await click(11, 'city'); const cut = await text(11, 'city'); await page.keyboard.press('Control+x'); await sleep(100)
    await click(12, 'city'); await page.keyboard.press('Control+v'); await sleep(700)
    out.cut = { cut, log: await newLog(n), r11: await text(11, 'city'), r12: await text(12, 'city') }
    // 5. 右クリック(範囲の外)
    await click(1, 'name'); await click(3, 'name', ['Shift'])
    const b = await cellBox(page, 6, 'prefecture')
    const evs = []
    await page.mouse.click(b.x + 20, b.y + b.height / 2, { button: 'right' })
    await sleep(300)
    out.menu = await page.evaluate(() => [...document.querySelectorAll('[role="menuitem"], [role="menuitemradio"]')].map((e) => `${e.textContent.trim()}${e.getAttribute('aria-disabled') === 'true' || e.hasAttribute('disabled') ? '(×)' : ''}`))
    out.menuBar = await bottom()
    await page.screenshot({ path: '/tmp/dogfood/P4/shots/30-menu.png' })
    await page.keyboard.press('Escape')
    // 6. 右クリック(行番号)
    const rh = await page.evaluate(() => { const e = document.querySelector('.ssg-body-row[data-row-key="7"] .ssg-row-header-cell, .ssg-row-header-cell'); const r = e.getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height } })
    await page.mouse.click(rh.x + rh.w / 2, rh.y + rh.h / 2, { button: 'right' })
    await sleep(300)
    out.rowMenu = await page.evaluate(() => [...document.querySelectorAll('[role="menuitem"], [role="menuitemradio"]')].map((e) => `${e.textContent.trim()}${e.getAttribute('aria-disabled') === 'true' || e.hasAttribute('disabled') ? '(×)' : ''}`))
    await page.keyboard.press('Escape')
    // 7. 取り直し中の右クリック
    await page.evaluate(() => { window.__serverConfig.minDelay = 3000; window.__serverConfig.maxDelay = 3000 })
    await page.click('[data-testid="refresh"]')
    await sleep(200)
    const b2 = await cellBox(page, 4, 'city')
    await page.mouse.click(b2.x + 20, b2.y + b2.height / 2, { button: 'right' })
    await sleep(300)
    out.menuRefetch = await page.evaluate(() => [...document.querySelectorAll('[role="menuitem"], [role="menuitemradio"]')].map((e) => `${e.textContent.trim()}${e.getAttribute('aria-disabled') === 'true' || e.hasAttribute('disabled') ? '(×)' : ''}`))
    await page.screenshot({ path: '/tmp/dogfood/P4/shots/31-menu-refetch.png' })
    await page.keyboard.press('Escape')
    await sleep(3500)
    // 8. 読んでいない行の右クリック
    await page.evaluate(() => { window.__serverConfig.minDelay = 3000; window.__serverConfig.maxDelay = 3000; document.querySelector('.ssg-scroll-container').scrollTop = 36 * 20000 })
    await sleep(500)
    const sk = await page.evaluate(() => { const e = [...document.querySelectorAll('.ssg-body-row')].find((r) => { const b = r.getBoundingClientRect(); return b.y > 400 && b.y < 700 && b.x > 200 }); const r = e.getBoundingClientRect(); return { x: r.x + 100, y: r.y, w: r.width, h: r.height, cls: e.className, key: e.getAttribute('data-row-key'), html: e.outerHTML.slice(0, 200) } })
    out.skeletonRow = sk
    await page.mouse.click(sk.x + 10, sk.y + sk.h / 2, { button: 'right' })
    await sleep(300)
    out.menuUnloaded = await page.evaluate(() => [...document.querySelectorAll('[role="menuitem"]')].map((e) => e.textContent.trim()))
    await page.keyboard.press('Escape')
  } catch (e) { out.error = String(e.stack || e) }
  out.console = consoleMsgs.filter((m) => !m.includes('[vite]') && !m.includes('React DevTools') && !m.includes('find の replace'))
  console.log(JSON.stringify(out, null, 1))
  await browser.close()
})()
