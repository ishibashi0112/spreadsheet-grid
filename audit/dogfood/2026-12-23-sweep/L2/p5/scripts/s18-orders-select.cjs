const { open, cell, dumpLogs } = require('./lib.cjs')
;(async () => {
  const { browser, page, logs } = await open('orders')
  const od = (expr) => page.evaluate(`(async () => { const s = window.__p5.orders; const g = s.grid(); return (${expr}) })()`)
  const st = async (tag) => console.log(tag, JSON.stringify(await page.evaluate(() => ({ pop: document.querySelectorAll('.ssg-select-editor-popover').length, ed: !!document.querySelector('.ssg-root input:focus, .ssg-root [role=combobox]'), focus: document.activeElement && (document.activeElement.className || document.activeElement.tagName) }))), JSON.stringify(await od('g.getActiveCell()')), JSON.stringify(await od('s.snapshotRows().slice(0,6).map(r => r.status)')))
  await cell(page, '1', 'status').click()
  for (let i = 0; i < 6; i++) {
    await page.keyboard.press('F2'); await page.waitForTimeout(80)
    await page.keyboard.press('ArrowDown'); await page.keyboard.press('Enter'); await page.waitForTimeout(80)
    await st(`iter ${i} after Enter`)
    await page.keyboard.press('ArrowUp'); await page.waitForTimeout(60)
  }
  await page.screenshot({ path: '/tmp/sweep/apps/L2/e2e/out/s18-orders-select.png' })
  console.log('--- logs'); console.log(dumpLogs(logs, (l) => !l.includes('[vite]')).slice(0, 1500))
  await browser.close()
})()
