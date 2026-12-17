// 最小再現(min.html)を 1 つずつ回す。BASE=http://localhost:5504/ node m-all.cjs <case> [keep|skeleton]
const { open, sleep, waitLoaded, cellBox } = require('./lib.cjs')
const kase = process.argv[2]
const refetch = process.argv[3] || 'keep'
;(async () => {
  const { browser, page, consoleMsgs } = await open({ query: `min.html?refetch=${refetch}` })
  const out = { kase, refetch }
  const log = () => page.evaluate(() => JSON.parse(JSON.stringify(window.__log)))
  try {
    await waitLoaded(page)
    await sleep(300)
    out.version = await page.evaluate(() => document.querySelector('.ssg-root') ? 'ok' : 'no root')
    if (kase === 'editor') {
      const n0 = (await log()).length
      const b = await cellBox(page, 3, 'city')
      await page.mouse.click(b.x + 20, b.y + b.height / 2)
      await page.keyboard.type('Xyz')
      await sleep(200)
      await page.evaluate(() => { window.__delay = 1500; window.__grid.current.refreshServerSide() })
      await sleep(400)
      out.during = await page.evaluate(() => ({ active: document.activeElement?.className, value: document.activeElement?.value, refetching: !!document.querySelector('.ssg-root--refetching'), skeletonRows: document.querySelectorAll('[data-skeleton-row]').length }))
      await page.keyboard.type('Abc')
      await page.keyboard.press('Enter')
      await sleep(2500)
      out.log = (await log()).slice(n0)
      out.db3city = await page.evaluate(() => window.__db[2].city)
      out.cell = await page.evaluate(() => document.querySelector('.ssg-body-row[data-row-key="3"] [data-ssg-col-key="city"]')?.textContent)
      out.alerts = await page.evaluate(() => [...document.querySelectorAll('[role="alert"], [role="status"], .ssg-ssrm-error-bar')].map((e) => e.textContent).filter(Boolean))
    } else if (kase === 'chip') {
      await page.evaluate(() => { window.__failSave = true; window.__saveDelay = 1200; window.__delay = 600 })
      const b = await cellBox(page, 1, 'name')
      await page.mouse.click(b.x + 20, b.y + b.height / 2)
      await page.keyboard.type('Fail')
      await page.keyboard.press('Enter')
      await sleep(100)
      await page.evaluate(() => window.__grid.current.applyState({ sort: [{ columnKey: 'name', direction: 'desc' }] }))
      // 失敗(約 1.2 秒)→ 取り直し(0.6 秒)
      await sleep(2300)
      out.after = await page.evaluate(() => {
        const chip = document.querySelector('.ssg-save-failed-chip')
        const cr = chip?.getBoundingClientRect()
        // チップのすぐ上の行
        const rows = [...document.querySelectorAll('.ssg-body-row[data-row-key]')].filter((r) => r.getAttribute('data-pane') === 'center')
        const above = cr ? rows.find((r) => { const b = r.getBoundingClientRect(); return b.bottom <= cr.top + 2 && b.bottom >= cr.top - 40 }) : null
        return { chip: chip?.textContent ?? null, chipTop: cr?.top, rowAboveKey: above?.getAttribute('data-row-key'), rowAboveName: above?.querySelector('[data-ssg-col-key="name"]')?.textContent, firstKeys: rows.slice(0, 3).map((r) => r.getAttribute('data-row-key')), refetching: !!document.querySelector('.ssg-root--refetching') }
      })
      await page.screenshot({ path: `/tmp/dogfood/P4/shots/m-chip-${refetch}-${process.env.TAG || 'v2'}.png` })
      await sleep(2500)
      out.later = await page.evaluate(() => !!document.querySelector('.ssg-save-failed-chip'))
    } else if (kase === 'unloaded') {
      out.r0 = await page.evaluate(() => { const d = window.__grid.current.getExportData({ rows: { start: 0, count: 500 } }); return { rows: d.rows.length, unloaded: d.unloadedRows } })
      out.view = await page.evaluate(() => { const d = window.__grid.current.getExportData({}); return { rows: d.rows.length, unloaded: d.unloadedRows } })
    }
  } catch (e) { out.error = String(e.stack || e) }
  out.console = consoleMsgs.filter((m) => !m.includes('[vite]') && !m.includes('React DevTools'))
  console.log(JSON.stringify(out, null, 1))
  await browser.close()
})()
