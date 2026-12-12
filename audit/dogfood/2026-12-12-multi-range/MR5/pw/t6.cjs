// 月の表: 離れた日の列を Ctrl+列見出しで足して塗る・列のグループの見出し・横と縦に流した先
const L = require('./lib.cjs')
const url = process.argv[2], label = process.argv[3]
;(async () => {
  const { browser, page, logs } = await L.openApp(url)
  const out = { steps: [] }
  let logN = 0
  const step = async (name, extra = {}) => {
    const s = await L.snap(page, '__month')
    const changes = await page.evaluate(() => window.__changes.splice(0))
    const newLogs = logs.slice(logN).map((l) => l.slice(0, 200)); logN = logs.length
    out.steps.push({ name, ...s, sel: [`${s.sel.length} cells`, ...s.sel.slice(0, 6)], changes: changes.map((c) => ({ n: c.changed.length, keys: [...new Set(c.changed.map((x) => x.key))], tos: [...new Set(c.changed.map((x) => x.to))] })), newLogs, ...extra })
  }
  const c = (r, k) => L.cell(page, r, k)
  const grp = async (key) => { const b = await page.locator(`.ssg-col-group-cell[data-ssg-col-group="${key}"]`).first().boundingBox(); return { x: b.x + 30, y: b.y + b.height / 2 } }
  // 塗る値をコピー
  await L.click(page, await c('M1', 'd5'))
  const v = await page.evaluate(() => window.__monthRows()[0].d5)
  await page.keyboard.press('Control+c')
  await page.waitForTimeout(150)
  await L.click(page, await L.header(page, 'd3'))
  await L.click(page, await L.header(page, 'd10'), 'Control')
  await step('1 two cols', { v })
  // 横に流す
  const sc = page.locator('.ssg-scroll-container').first()
  const sb = await sc.boundingBox()
  await page.mouse.move(sb.x + 600, sb.y + 300)
  await page.mouse.wheel(700, 0)
  await page.waitForTimeout(400)
  await L.click(page, await L.header(page, 'd24'), 'Control')
  await step('2 ctrl header after h-scroll')
  await page.screenshot({ path: `/tmp/dogfood-mr/MR5/shots/${label}-month-2.png` })
  await page.keyboard.press('Control+v')
  await page.waitForTimeout(400)
  await step('3 paste fill 3 cols')
  await page.screenshot({ path: `/tmp/dogfood-mr/MR5/shots/${label}-month-3.png` })
  await page.keyboard.press('Control+z')
  await page.waitForTimeout(300)
  await step('4 undo')
  // 列のグループの見出し
  await page.mouse.wheel(-2000, 0)
  await page.waitForTimeout(300)
  await L.click(page, await c('M2', 'd2'))
  await L.click(page, await grp('w2'), 'Control')
  await step('5 ctrl group header w2')
  // 縦に流した先(60 行)
  await page.mouse.move(sb.x + 600, sb.y + 300)
  await page.mouse.wheel(0, 1600)
  await page.waitForTimeout(400)
  await L.click(page, await c('M55', 'd4'), 'Control')
  await L.drag(page, await c('M57', 'store'), await c('M58', 'd3'), 'Control')
  await step('6 after v-scroll')
  await page.screenshot({ path: `/tmp/dogfood-mr/MR5/shots/${label}-month-6.png` })
  // 固定列の上(担当 = 書けない列)で Delete
  await page.keyboard.press('Delete')
  await page.waitForTimeout(300)
  await step('7 delete')
  await page.mouse.wheel(0, -2000)
  await page.waitForTimeout(400)
  await step('8 back to top')
  await page.screenshot({ path: `/tmp/dogfood-mr/MR5/shots/${label}-month-8.png` })
  await page.keyboard.press('Control+z')
  await page.waitForTimeout(300)
  await step('9 undo')
  out.logs = logs
  L.save(`t6-${label}`, out)
  await browser.close()
})().catch((e) => { console.error(e); process.exit(1) })
