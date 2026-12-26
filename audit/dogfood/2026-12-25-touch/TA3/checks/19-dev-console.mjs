// 開発時の知らせ: 同じ操作を touch=1 / touch=0 で行い、コンソールの全部(log 以外)を比べる
import { launch, open, cellAt, bar, tapBtn, sleep, marks, DEV } from './lib.mjs'
const b = await launch()
for (const tab of ['shift', 'lazy', 'sales&store=signal&n=400', 'sales&store=store&n=400', 'sales&store=asyncLatest&n=400&delay=400', 'sales&store=async&n=400&delay=400']) for (const t of [1, 0]) {
  const o = await open(`tab=${tab}&touch=${t}`, { base: DEV }); const { page, f } = o
  page.on('console', (m) => { if (!['warning', 'error'].includes(m.type()) && /ssg|solid|STRICT|EFFECT|HUGE|REACT/i.test(m.text())) page.msgs.push(m.type() + ': ' + m.text().slice(0, 200)) })
  const isShift = !tab.startsWith('sales')
  try {
    const pts = isShift ? [await cellAt(page, 3, 'd1'), await cellAt(page, 5, 'd1')] : await page.evaluate(() => { const v = document.querySelector('.ssg-scroll-container').getBoundingClientRect(); return [150, 220].map((y) => ({ x: v.x + 200, y: v.y + y })) })
    await f.tap(pts[0]); await f.press(pts[1]); if (await bar(page)) { await tapBtn(page, f, 'コピー', '.ssg-touch-bar'); await f.press(pts[1]); await tapBtn(page, f, 'ほかの操作', '.ssg-touch-bar'); await page.keyboard.press('Escape') }
    const m = await marks(page); if (m.end) await f.drag(m.end, { x: m.end.x, y: m.end.y + 80 })
    await f.drag({ x: pts[1].x, y: pts[1].y + 100 }, { x: pts[1].x, y: pts[1].y - 100 }); await f.drag({ x: pts[1].x + 80, y: pts[1].y }, { x: pts[1].x - 80, y: pts[1].y })
    if (tab.includes('async')) { await page.evaluate(() => window.__t.sales.refetch()); await sleep(150); await f.press(pts[1]); await sleep(900) }
    else if (isShift) await page.evaluate(() => window.__t.shift.setRows((r) => r.slice(1)))
    await sleep(300)
    await page.evaluate(() => window.__t.setTab(new URLSearchParams(location.search).get('tab') === 'shift' ? 'sales' : 'shift')); await sleep(700)
  } catch (e) { console.log('  ! ', e.message.slice(0, 200)) }
  const c = {}; for (const m of page.msgs) { const k = m.replace(/\s+/g, ' ').slice(0, 220); c[k] = (c[k] ?? 0) + 1 }
  console.log(tab, 'touch=' + t, Object.keys(c).length ? JSON.stringify(c, null, 1) : 'なし')
  await o.ctx.close()
}
await b.close()
