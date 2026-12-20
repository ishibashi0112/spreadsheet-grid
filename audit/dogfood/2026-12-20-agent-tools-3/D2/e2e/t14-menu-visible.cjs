// 見えている行・アクティブセルの右クリック
const { open, show } = require('./lib.cjs')
const q = process.argv[2] ?? ''
;(async () => {
  const count = (t) => t.page.evaluate(() => document.querySelectorAll('[role="menuitem"]').length)
  const rc = async (t, key) => {
    const loc = t.page.locator(`.ssg-body-row[data-row-key="${key}"] [data-ssg-col-key="name"]`).first()
    const box = await loc.boundingBox()
    await t.page.mouse.click(box.x + 20, box.y + 10, { button: 'right' })
    await t.page.waitForTimeout(300)
    const n = await count(t)
    await t.page.keyboard.press('Escape')
    await t.page.waitForTimeout(100)
    return { y: Math.round(box.y), n }
  }
  let t = await open(q)
  console.log('fresh visible P-0005', JSON.stringify(await rc(t, 'P-0005')))
  console.log('again P-0006', JSON.stringify(await rc(t, 'P-0006')))
  await t.page.locator('.ssg-body-row[data-row-key="P-0007"] [data-ssg-col-key="name"]').first().click()
  console.log('active P-0007', JSON.stringify(await rc(t, 'P-0007')))
  await t.browser.close()
  t = await open(q)
  await t.page.locator('.ssg-body-row[data-row-key="P-0001"] [data-ssg-col-key="name"]').first().click()
  await t.page.keyboard.type('abc'); await t.page.keyboard.press('Enter')
  await t.page.keyboard.press('Control+z')
  await t.frames(4)
  console.log('after undo P-0001(active?)', JSON.stringify(await t.grid((g) => { const c = g.getActiveCell(); return c && { key: g.getRowKey(c.row), col: c.col } })), JSON.stringify(await rc(t, 'P-0001')))
  console.log('P-0010', JSON.stringify(await rc(t, 'P-0010')))
  console.log('P-0021 (below?)', JSON.stringify(await t.page.locator('.ssg-body-row[data-row-key="P-0021"]').first().boundingBox()), JSON.stringify(await t.page.locator('.ssg-root').boundingBox()))
  await t.browser.close()
})()