// clientSide: 検索と置換の「選んだ範囲だけ」を複数の範囲で
const L = require('./lib.cjs')
const variant = process.argv[2] || 'check-first'
;(async () => {
  const { browser, page, logs } = await L.open('?tab=client')
  await page.waitForTimeout(800)
  const rows = await page.evaluate(() => window.__mr4.getRows().slice(0, 40).map((r) => ({ id: r.id, contact: r.contact, prefecture: r.prefecture, memo: r.memo })))
  // 範囲: 都道府県 0..5 / 都道府県 10..14 / 担当者〜都道府県 15..17
  const inRanges = (i, key) => (key === 'prefecture' && ((i >= 0 && i <= 5) || (i >= 10 && i <= 14) || (i >= 15 && i <= 17))) || (key === 'contact' && i >= 15 && i <= 17)
  const counts = {}
  rows.forEach((r, i) => { if (inRanges(i, 'prefecture')) counts[r.prefecture] = (counts[r.prefecture] || 0) + 1 })
  const query = Object.entries(counts).sort((a, b) => b[1] - a[1])[0][0]
  const expected = rows.flatMap((r, i) => ['contact', 'prefecture'].filter((k) => inRanges(i, k) && String(r[k]).includes(query)).map((k) => `${r.id}:${k}`))
  console.log(variant, 'query', query, 'expected in ranges', expected.length, expected.join(' '))
  await L.drag(page, 0, 'prefecture', 5, 'prefecture')
  await L.drag(page, 10, 'prefecture', 14, 'prefecture', 'Control')
  await L.drag(page, 15, "contact", 17, "prefecture", "Control")
  console.log('ranges', JSON.stringify(await L.ranges(page)))
  await page.keyboard.press('Control+h')
  await page.waitForSelector('.ssg-find-bar-check input', { timeout: 3000 })
  const scope = page.locator('.ssg-find-bar-check input')
  const findInput = page.locator('.ssg-find-bar-input').first()
  if (variant === 'check-first') {
    await scope.check()
    await findInput.click()
    await page.keyboard.type(query)
  } else {
    // 打ってから(最初の当たりへ移った後)チェックを入れる
    await page.keyboard.type(query)
    await page.waitForTimeout(500)
    console.log('ranges after typing', JSON.stringify(await L.ranges(page)))
    await scope.check()
  }
  await page.waitForTimeout(800)
  const count = await page.locator('.ssg-find-bar-count').innerText()
  console.log('count', count)
  const scopeOverlays = await page.evaluate(() => [...document.querySelectorAll('.ssg-find-scope-overlay')].map((e) => e.getAttribute('style')))
  console.log('scope overlays', scopeOverlays.length)
  await page.screenshot({ path: `../shots/c1-${variant}-scope.png` })
  // ↓ で全部の当たりを回って、選択の行を記録
  const visited = []
  for (let i = 0; i < expected.length + 1; i++) {
    const s = await page.evaluate(() => window.__mr4.grid.current.getSelection())
    const r = s?.type === 'cell' ? s.range.start.row : null
    visited.push(`${r}:${s?.range?.start?.col}`)
    await page.locator('.ssg-find-bar-btn[aria-label="次のヒットへ"]').click()
    await page.waitForTimeout(60)
  }
  console.log('visited', visited.join(' '))
  // すべて置換
  await page.locator('.ssg-find-bar-input').nth(1).fill('東京都')
  await L.clearLog(page)
  await page.locator('.ssg-find-bar-text-btn', { hasText: 'すべて置換' }).click()
  await page.waitForTimeout(1000)
  const msg = await page.locator('.ssg-find-bar-message').innerText()
  console.log('message', msg)
  const lg = await L.log(page)
  const changed = lg.filter((e) => e.kind === 'onRowsChange').flatMap((e) => e.data)
  console.log('changed', changed.length, changed.map((c) => `${c.id}:${c.key}:${c.from}->${c.to}`).join(' '))
  const outside = changed.filter((c) => { const i = c.id - 1; return !inRanges(i, c.key) })
  console.log('outside of ranges', outside.length)
  // 選択の列で東京都は候補なので書けるはず。担当者の列(文字)に query は無いはず
  await page.keyboard.press('Escape')
  await page.waitForTimeout(200)
  await L.click(page, 1, 'name')
  await page.keyboard.press('Control+z')
  await page.waitForTimeout(300)
  const back = await page.evaluate(() => window.__mr4.getRows().slice(0, 40).map((r) => r.prefecture))
  console.log('undo restores', JSON.stringify(back) === JSON.stringify(rows.map((r) => r.prefecture)))
  console.log('ranges after undo', JSON.stringify(await L.ranges(page)))
  console.log(L.noise(logs).join('\n'))
  await browser.close()
})()
