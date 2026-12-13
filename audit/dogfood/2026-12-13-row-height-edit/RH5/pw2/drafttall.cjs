// 36px の行で所見に長い文を打っている間(下書き)のエディタと、保存した後の高さ
const { open, cellBox, installHelpers } = require('../pw/lib.cjs')
;(async () => {
  const url = process.argv[2] ?? 'http://localhost:5805/?rows=signal&fail=0'
  const tag = process.argv[3] ?? 'solid'
  const { browser, page } = await open(url, { dsf: 2, viewport: { width: 1400, height: 600 } })
  await installHelpers(page)
  const b = await cellBox(page, 1, 'note')
  await page.mouse.dblclick(b.x, b.y); await page.waitForTimeout(150)
  await page.keyboard.type('モーターの温度が高い。冷却ファンのベルトを交換し、三相の電圧を測り直した。来週もう一度測る。')
  await page.keyboard.press('Alt+Enter')
  await page.keyboard.type('2 行目のメモ。')
  await page.waitForTimeout(200)
  const g = await page.evaluate(() => { const e = document.querySelector('.ssg-cell-editor'); const t = e.querySelector('textarea'); const r = e.getBoundingClientRect(); return { editor: [r.top, r.height], ta: [t.clientHeight, t.scrollHeight], row: document.querySelector('.ssg-body-row[data-pane="center"][data-row-key="1"]').getBoundingClientRect().height } })
  console.log('draft (in editor)', JSON.stringify(g))
  await page.screenshot({ path: `/tmp/dogfood-rh/RH5/shots/draft-tall-${tag}-editor.png`, clip: { x: 0, y: 100, width: 1400, height: 220 } })
  await page.keyboard.press('Shift+Tab'); await page.waitForTimeout(200)
  console.log('draft (moved away) row h', await page.evaluate(() => document.querySelector('.ssg-body-row[data-pane="center"][data-row-key="1"]').getBoundingClientRect().height), 'cell text', await page.evaluate(() => document.querySelector('.ssg-body-row[data-pane="center"][data-row-key="1"] [data-ssg-col-key="note"]').textContent.slice(0, 40)))
  await page.screenshot({ path: `/tmp/dogfood-rh/RH5/shots/draft-tall-${tag}-moved.png`, clip: { x: 0, y: 100, width: 1400, height: 220 } })
  await page.keyboard.press('Enter'); await page.waitForTimeout(300)
  console.log('saved row h', await page.evaluate(() => document.querySelector('.ssg-body-row[data-pane="center"][data-row-key="1"]').getBoundingClientRect().height))
  await page.screenshot({ path: `/tmp/dogfood-rh/RH5/shots/draft-tall-${tag}-saved.png`, clip: { x: 0, y: 100, width: 1400, height: 260 } })
  await browser.close()
})()
