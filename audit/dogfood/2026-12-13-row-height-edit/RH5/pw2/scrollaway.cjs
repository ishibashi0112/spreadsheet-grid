// 編集中の行をホイールで見えなくして戻す(エディタが text の欄 / 複数行の欄)
const { open, rowRects, activeInfo, stripInfo, cellText, cellBox, installHelpers, events, editingCol } = require('../pw/lib.cjs')
;(async () => {
  const base = process.argv[2] ?? 'http://localhost:5805/?rows=signal&fail=0'
  const tag = process.argv[3] ?? 'solid'
  const { browser, page, consoleMsgs } = await open(base)
  await installHelpers(page)
  const st = async (label) => {
    const info = await page.evaluate(() => {
      const s = document.querySelector('[data-ssg-row-edit-strip]')
      const ed = document.querySelector('.ssg-cell-editor')
      const sc = s && getComputedStyle(s)
      const er = ed?.getBoundingClientRect()
      const r2 = [...document.querySelectorAll('.ssg-body-row[data-row-key="2"]')].map((e) => { const b = e.getBoundingClientRect(); return [Math.round(b.top), Math.round(b.bottom)] })
      const sb = s?.getBoundingClientRect()
      return {
        strip: s ? { top: Math.round(sb.top), disp: sc.display, vis: sc.visibility, hidden: s.hidden, op: sc.opacity } : null,
        editor: ed ? { top: Math.round(er.top), h: Math.round(er.height), vis: getComputedStyle(ed).visibility } : null,
        row2: r2,
        editingRows: [...new Set([...document.querySelectorAll('.ssg-body-row--row-editing')].map((e) => e.getAttribute('data-row-key')))],
        active: document.activeElement?.tagName + '.' + (document.activeElement?.className ?? ''),
      }
    })
    console.log(label, JSON.stringify(info))
  }
  for (const col of ['inspector', 'note']) {
    console.log('=== editor col', col)
    let b = await cellBox(page, 2, col)
    await page.mouse.dblclick(b.x, b.y)
    await page.waitForTimeout(150)
    await page.keyboard.press('End')
    await page.keyboard.type('Z')
    await st('start')
    await page.mouse.move(700, 500)
    for (let i = 0; i < 6; i++) { await page.mouse.wheel(0, 120); await page.waitForTimeout(60) }
    await page.waitForTimeout(300)
    await st('wheel 720')
    await page.screenshot({ path: `/tmp/dogfood-rh/RH5/shots/scrollaway-${tag}-${col}.png`, clip: { x: 0, y: 0, width: 1400, height: 500 } })
    for (let i = 0; i < 6; i++) { await page.mouse.wheel(0, -120); await page.waitForTimeout(60) }
    await page.waitForTimeout(300)
    await st('back')
    await page.keyboard.type('Y')
    await page.waitForTimeout(150)
    console.log('typed Y: cell', await cellText(page, 2, col))
    await page.keyboard.press('Escape')
    await page.waitForTimeout(200)
    await st('after Esc')
    await page.evaluate(() => window.__rh5.grid().stopRowEdit({ cancel: true }))
    await page.waitForTimeout(200)
  }
  console.log('events:', JSON.stringify(await events(page)))
  await browser.close()
})()
