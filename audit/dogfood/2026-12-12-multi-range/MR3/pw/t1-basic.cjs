// 平らな 20 万行: 足し方を混ぜて、枠・バー・ranges・aria-selected をそろえて見る → Delete → 元に戻す
const { open, cellBox, ctrlClick, ctrlDrag, drag, snapshot, rowHeaderBox, colHeaderBox, visibleRowKeys } = require('./lib.cjs')
;(async () => {
  const { browser, page, logs } = await open(process.argv[2] || '')
  const vis = await visibleRowKeys(page)
  const k = (i) => vis[i].key
  console.log('first rows', vis.slice(0, 10).map((v) => v.key).join(','))
  // 1) 普通のクリックで 1 セル
  let p = await cellBox(page, k(0), 'date'); await page.mouse.click(p.x, p.y)
  // 2) Ctrl+クリックで離れた 1 セル
  p = await cellBox(page, k(2), 'amount'); await ctrlClick(page, p.x, p.y)
  // 3) Ctrl+ドラッグで 3x2
  await ctrlDrag(page, await cellBox(page, k(4), 'dept'), await cellBox(page, k(6), 'account'))
  // 4) Ctrl+行番号
  p = await rowHeaderBox(page, k(8)); await ctrlClick(page, p.x, p.y)
  let s = await snapshot(page)
  console.log('after 4:', JSON.stringify(s.ranges), '\nbar:', s.bar, '\naria-selected:', s.selectedCount, s.selectedCells.join(' '), '\noverlays:', JSON.stringify(s.overlays))
  await page.screenshot({ path: '../shots/t1-4ranges.png' })
  // 5) Ctrl+列見出し(摘要)
  p = await colHeaderBox(page, 'memo'); await ctrlClick(page, p.x, p.y)
  s = await snapshot(page)
  console.log('after 5:', JSON.stringify(s.ranges), '\nbar:', s.bar, '\naria-selected:', s.selectedCount, '\noverlays:', s.overlays.length, JSON.stringify(s.overlays.map(o=>o.cls)))
  await page.screenshot({ path: '../shots/t1-5ranges.png' })
  // 6) Delete を測る
  const t0 = Date.now()
  await page.keyboard.press('Delete')
  await page.waitForFunction(() => window.__changes.length > 0, null, { timeout: 60000 })
  const t1 = Date.now()
  const diff = await page.evaluate(() => { const d = window.__diff(); const byKey = {}; for (const c of d) byKey[c.key] = (byKey[c.key] || 0) + 1; return { n: d.length, byKey, sample: d.filter(c => c.key !== 'memo').slice(0, 20) } })
  console.log('Delete ms', t1 - t0, JSON.stringify(diff))
  s = await snapshot(page)
  console.log('after delete ranges', s.ranges.length, 'bar', s.bar)
  // 7) 元に戻す
  await page.keyboard.press('Control+z')
  await page.waitForFunction(() => window.__changes.length > 1, null, { timeout: 60000 })
  const undoDiff = await page.evaluate(() => { const d = window.__diff(); const byKey = {}; for (const c of d) byKey[c.key] = (byKey[c.key] || 0) + 1; return byKey })
  s = await snapshot(page)
  console.log('undo diff', JSON.stringify(undoDiff), 'ranges after undo', JSON.stringify(s.ranges), 'bar', s.bar)
  // 元の行と同じか
  const same = await page.evaluate(() => { const a = window.__changes[0].prev, b = window.__rows(); if (a.length !== b.length) return 'len'; let n = 0; for (let i = 0; i < a.length; i++) for (const key of Object.keys(a[i])) if (a[i][key] !== b[i][key]) n++; return n })
  console.log('diff vs original after undo:', same)
  await page.keyboard.press('Control+Shift+z')
  await page.waitForTimeout(500)
  s = await snapshot(page)
  console.log('redo ranges', JSON.stringify(s.ranges), 'bar', s.bar)
  console.log(logs.filter(l => !l.includes('vite') && !l.includes('DevTools')).join('\n'))
  await browser.close()
})()
