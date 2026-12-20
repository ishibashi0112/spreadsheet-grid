// 同じ行のキーの要素が 2 つあるか(Solid 版の行の使い回し)
const { open, show } = require('./lib.cjs')
;(async () => {
  const t = await open('?group=1', { policy: 'yes' })
  const { run, grid, page } = t
  await run('parts_open_rows', { target: 'groups', open: false, keys: ['センサー'], column: null })
  await run('parts_delete_rows', { rowKeys: ['P-0006', 'P-0045'] })
  await run('parts_delete_rows', { rowKeys: ['P-0021', 'P-0024'] })
  show('scrollTop before click', await page.evaluate(() => [...document.querySelectorAll('.ssg-root *')].filter((e) => e.scrollTop > 0).map((e) => [e.className.slice(0, 40), e.scrollTop])))
  await page.locator('.ssg-body-row[data-row-key^="P-"] [data-ssg-col-key="name"]').first().click()
  await page.keyboard.press('Control+z')
  await t.frames(6)
  await page.waitForTimeout(300)
  const dump = await page.evaluate(() => [...document.querySelectorAll('.ssg-body-row')].map((el) => {
    const r = el.getBoundingClientRect()
    return { key: el.getAttribute('data-row-key'), y: Math.round(r.top), h: Math.round(r.height), pane: el.closest('[data-pane]')?.getAttribute('data-pane'), name: el.querySelector('[data-ssg-col-key="name"]')?.textContent, reused: el.hasAttribute('data-ssg-reused'), style: el.getAttribute('style')?.slice(0, 80) }
  }).filter((x) => x.pane !== 'left'))
  show('rows (center pane)', dump.slice(0, 40))
  show('scrollTop after', await page.evaluate(() => [...document.querySelectorAll('.ssg-root *')].filter((e) => e.scrollTop > 0).map((e) => [e.className.slice(0, 40), e.scrollTop])))
  show('active', await grid((g) => { const c = g.getActiveCell(); return c && { key: g.getRowKey(c.row), row: c.row, col: c.col } }))
  await page.screenshot({ path: '/tmp/d2-t16.png' })
  await t.browser.close()
})()