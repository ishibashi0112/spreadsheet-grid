const { open, cellBox, ctrlClick, ctrlDrag, snapshot, colHeaderBox, visibleRowKeys } = require('./lib.cjs')
const R = (s) => JSON.stringify(s.ranges)
;(async () => {
  const { browser, page, logs } = await open('n=20000&f=menu')
  const vis = await visibleRowKeys(page)
  const k = (i) => vis[i].key
  const setup = async () => {
    await page.mouse.click(...Object.values(await cellBox(page, k(0), 'memo')))
    await ctrlDrag(page, await cellBox(page, k(2), 'amount'), await cellBox(page, k(4), 'owner'))
    await ctrlClick(page, ...Object.values(await cellBox(page, k(6), 'date')))
  }
  await setup()
  await page.evaluate(() => window.__grid.applyState({ sort: [{ columnKey: 'memo', direction: 'desc' }] })); await page.waitForTimeout(500)
  console.log('after applyState sort', R(await snapshot(page)))
  await page.evaluate(() => window.__grid.applyState({ sort: [] })); await page.waitForTimeout(500)
  await setup()
  // 列を隠す(applyState columns)
  const st = await page.evaluate(() => window.__grid.getState())
  console.log('state columns', JSON.stringify(st.columns?.slice(0, 2)))
  await page.evaluate(() => { const s = window.__grid.getState(); window.__grid.applyState({ columns: s.columns.map((c) => c.key === 'account' ? { ...c, hidden: true } : c) }) }); await page.waitForTimeout(500)
  console.log('after hide column', R(await snapshot(page)))
  console.log(logs.filter((l) => !l.includes('vite') && !l.includes('DevTools')).join('\n'))
  await browser.close()
})()
