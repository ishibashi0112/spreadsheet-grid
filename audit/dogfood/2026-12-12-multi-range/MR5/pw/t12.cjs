const L = require('./lib.cjs')
const url = process.argv[2]
;(async () => {
  const { browser, page, logs } = await L.openApp(url)
  const c = (r, k) => L.cell(page, r, k)
  const pr = async (n) => { const s = await L.snap(page); const ch = await page.evaluate(() => window.__changes.splice(0).map((x) => x.changed.length)); console.log(n, '|', s.bar.replace(/^.*?セル /, 'セル '), '| ch', JSON.stringify(ch)) }
  for (const multi of [false, true]) {
    await L.click(page, await c('S00002', 'store'))
    if (multi) await L.drag(page, await c('S00004', 'slot'), await c('S00005', 'slot'), 'Control')
    else await L.drag(page, await c('S00004', 'slot'), await c('S00005', 'slot'))
    const fh = await page.locator('.ssg-fill-handle').first().boundingBox()
    console.log('fh', JSON.stringify(fh))
    await page.mouse.dblclick(fh.x + fh.width / 2, fh.y + fh.height / 2); await page.waitForTimeout(800)
    await pr(`fill dblclick multi=${multi}`)
    await page.keyboard.press('Control+z'); await page.waitForTimeout(500)
    await pr('undo')
  }
  // 打って Enter(1 つの範囲)
  await L.drag(page, await c('S00004', 'memo'), await c('S00006', 'memo'))
  await page.keyboard.type('abc'); await page.keyboard.press('Enter'); await page.waitForTimeout(300)
  await pr('single range type+enter')
  await browser.close()
})().catch((e) => { console.error(e); process.exit(1) })
