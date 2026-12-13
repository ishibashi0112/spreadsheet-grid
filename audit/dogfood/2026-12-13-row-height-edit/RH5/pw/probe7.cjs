const { open, rowRects, activeInfo, stripInfo, cellText, cellBox, installHelpers, events, editingCol } = require('./lib.cjs')
;(async () => {
  const mode = process.argv[2] ?? 'signal'
  const base = process.argv[3] ?? 'http://localhost:5805'
  const tabToNote = process.argv[4] === 'tab'
  const { browser, page, consoleMsgs } = await open(`${base}/?rows=${mode}&fail=0`)
  await installHelpers(page)
  const st = async (label) => console.log(label, JSON.stringify({
    strip: await stripInfo(page).then((s) => s && { top: s.top, display: s.display, vis: s.visibility }),
    editorRect: await page.evaluate(() => { const e = document.querySelector('.ssg-cell-editor'); if (!e) return null; const r = e.getBoundingClientRect(); return [Math.round(r.top), Math.round(r.left), getComputedStyle(e).visibility] }),
    row2: (await rowRects(page)).filter((r) => r.key === '2').map((r) => r.top)[0] ?? null,
    editingRows: await page.evaluate(() => [...new Set([...document.querySelectorAll('.ssg-body-row--row-editing')].map((e) => e.getAttribute('data-row-key')))]),
    active: await activeInfo(page),
  }))
  let b = await cellBox(page, 2, 'inspector')
  await page.mouse.dblclick(b.x, b.y)
  await page.waitForTimeout(150)
  await page.keyboard.press('Control+A')
  await page.keyboard.type('Scrolly')
  if (tabToNote) { await page.keyboard.press('Tab'); await page.waitForTimeout(100) }
  await st('start')
  await page.mouse.move(700, 500)
  for (let k = 1; k <= 6; k++) {
    await page.mouse.wheel(0, 120); await page.waitForTimeout(250)
    await st('wheel ' + k)
    if (k === 3) await page.screenshot({ path: `/tmp/dogfood-rh/RH5/shots/scroll3-${mode}-${tabToNote ? 'tab' : 'notab'}.png` })
  }
  for (let k = 1; k <= 6; k++) { await page.mouse.wheel(0, -120); await page.waitForTimeout(250) }
  await st('back')
  await page.screenshot({ path: `/tmp/dogfood-rh/RH5/shots/scrollback-${mode}-${tabToNote ? 'tab' : 'notab'}.png` })
  console.log('events:', JSON.stringify(await events(page)))
  await browser.close()
})()
