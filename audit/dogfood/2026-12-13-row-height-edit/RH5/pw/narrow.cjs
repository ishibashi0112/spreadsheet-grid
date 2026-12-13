// 狭い画面: Tab で右の欄へ進むと横にスクロールし、帯が見える所に残るか
const { open, cellBox, installHelpers, editingCol, stripInfo } = require('./lib.cjs')
const url = process.argv[2] ?? 'http://localhost:5805/?rows=signal&fail=0'
const tag = url.includes('5805') ? 'solid' : 'react'
;(async () => {
  const { browser, page } = await open(url, { viewport: { width: +(process.env.W ?? 640), height: 800 } })
  await installHelpers(page)
  const st = async (label) => {
    const g = await page.evaluate(() => { const sc = document.querySelector('.ssg-scroll-container'); const r = sc.getBoundingClientRect(); const s = document.querySelector('[data-ssg-row-edit-strip]')?.getBoundingClientRect(); const ed = document.querySelector('.ssg-cell-editor')?.getBoundingClientRect(); return { sl: Math.round(sc.scrollLeft), grid: [Math.round(r.left), Math.round(r.right)], strip: s && [Math.round(s.left), Math.round(s.right), Math.round(s.top)], ed: ed && [Math.round(ed.left), Math.round(ed.right)] } })
    console.log(label, await editingCol(page), JSON.stringify(g))
  }
  let b = await cellBox(page, 3, 'name')
  await page.mouse.dblclick(b.x, b.y); await page.waitForTimeout(200)
  await st('start')
  for (let i = 0; i < 6; i++) { await page.keyboard.press('Tab'); await page.waitForTimeout(200); await st('tab' + (i + 1)) }
  await page.keyboard.press('Control+A'); await page.keyboard.press('Delete'); await page.keyboard.press('Enter'); await page.waitForTimeout(300)
  await st('error')
  await page.screenshot({ path: `/tmp/dogfood-rh/RH5/shots/narrow-error-${tag}.png` })
  await page.keyboard.press('Tab'); await page.waitForTimeout(200); await st('tab->save')
  await page.keyboard.press('Tab'); await page.waitForTimeout(200); await st('tab->cancel')
  await page.keyboard.press('Tab'); await page.waitForTimeout(300); await st('tab->first')
  await page.screenshot({ path: `/tmp/dogfood-rh/RH5/shots/narrow-first-${tag}.png` })
  await browser.close()
})()
