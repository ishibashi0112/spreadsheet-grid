// axe-core と強制カラー
const fs = require('fs')
const { open, cellBox, ctrlClick, ctrlDrag, drag, snapshot, colHeaderBox, visibleRowKeys } = require('./lib.cjs')
const axeSrc = fs.readFileSync(require.resolve('/tmp/dogfood-mr/MR3/node_modules/axe-core/axe.min.js'), 'utf8')
;(async () => {
  const { browser, page, logs } = await open('n=20000&f=' + (process.argv[2] || ''))
  const vis = await visibleRowKeys(page)
  const k = (i) => vis[i].key
  await drag(page, await cellBox(page, k(0), 'date'), await cellBox(page, k(2), 'dept'))
  await ctrlDrag(page, await cellBox(page, k(1), 'dept'), await cellBox(page, k(4), 'memo'))
  await ctrlClick(page, ...Object.values(await cellBox(page, k(7), 'amount')))
  await page.addScriptTag({ content: axeSrc })
  const res = await page.evaluate(async () => {
    const r = await window.axe.run(document.querySelector('.ssg-root') || document, { resultTypes: ['violations'] })
    return r.violations.map((v) => `${v.id} [${v.impact}] ${v.nodes.length}: ${v.help} :: ${v.nodes.slice(0, 2).map((n) => n.target.join(' ')).join(' ; ')}`)
  })
  console.log('axe violations:\n' + res.join('\n'))
  // 読み上げ: アクティブセルの aria と範囲のセル
  const aria = await page.evaluate(() => {
    const active = document.querySelector('[role=grid]')
    const cells = [...document.querySelectorAll('[role=gridcell][aria-selected=true]')].map((e) => e.closest('[role=row]').getAttribute('aria-rowindex') + '/' + e.getAttribute('aria-colindex'))
    const desc = document.getElementById(document.activeElement.getAttribute('aria-activedescendant') || '')
    return { cells, activeDesc: desc ? desc.outerHTML.slice(0, 300) : null, live: [...document.querySelectorAll('[aria-live]')].map((e) => e.className + ':' + e.textContent).join(' | ') }
  })
  console.log(JSON.stringify(aria, null, 1))
  // 強制カラー
  await page.emulateMedia({ forcedColors: 'active' })
  await page.waitForTimeout(300)
  await page.screenshot({ path: '../shots/t13-forced.png', clip: { x: 0, y: 160, width: 1100, height: 330 } })
  await page.emulateMedia({ forcedColors: 'none', colorScheme: 'dark' })
  await browser.close()
})()
