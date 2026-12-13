// 編集中の行をスクロールで見えなくして戻す
const { open, rowRects, activeInfo, stripInfo, cellText, cellBox, installHelpers, events, editingCol } = require('./lib.cjs')
;(async () => {
  const mode = process.argv[2] ?? 'signal'
  const base = process.argv[3] ?? 'http://localhost:5805'
  const { browser, page, consoleMsgs } = await open(`${base}/?rows=${mode}&fail=0`)
  await installHelpers(page)
  await page.evaluate(() => window.__snap())
  const st = async (label) => console.log(label, JSON.stringify({
    strip: (await stripInfo(page))?.top ?? null,
    editingRows: await page.evaluate(() => [...new Set([...document.querySelectorAll('.ssg-body-row--row-editing')].map((e) => e.getAttribute('data-row-key')))]),
    editor: await editingCol(page), active: await activeInfo(page),
    insp2: await cellText(page, 2, 'inspector'),
    scrollTop: await page.evaluate(() => document.querySelector('.ssg-scroll-container')?.scrollTop),
  }))
  let b = await cellBox(page, 2, 'inspector')
  await page.mouse.dblclick(b.x, b.y)
  await page.waitForTimeout(150)
  await page.keyboard.press('Control+A')
  await page.keyboard.type('Scrolly')
  await page.keyboard.press('Tab')
  await page.waitForTimeout(100)
  await st('start')
  await page.mouse.move(700, 500)
  for (let i = 0; i < 3; i++) { await page.mouse.wheel(0, 120); await page.waitForTimeout(60) }
  await page.waitForTimeout(300)
  await st('wheel 360')
  for (let i = 0; i < 3; i++) { await page.mouse.wheel(0, 120); await page.waitForTimeout(60) }
  await page.waitForTimeout(300)
  await st('wheel 720')
  for (let i = 0; i < 6; i++) { await page.mouse.wheel(0, -120); await page.waitForTimeout(60) }
  await page.waitForTimeout(300)
  await st('back')
  console.log('events:', JSON.stringify(await events(page)))
  await page.keyboard.type('X')
  await page.waitForTimeout(150)
  await st('typed X')
  await page.keyboard.press('Enter')
  await page.waitForTimeout(250)
  await st('Enter')
  console.log('events:', JSON.stringify(await events(page)))
  console.log('diff:', JSON.stringify(await page.evaluate(() => window.__diff())))
  console.log(consoleMsgs.filter((m) => !m.includes('[vite]')).map((m) => m.split('\n')[0]).join('\n'))
  await browser.close()
})()
