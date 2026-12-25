import { launch, open, sleep, diffRows, devices } from './lib.mjs'
const b = await launch()
for (const [dev, q] of [['iPhone 13', ''], ['Pixel 7', ''], ['iPhone 13', '?touch=0']]) {
  const s = await open(b, { device: devices[dev], query: q }); await s.page.getByRole('button', { name: '棚の外' }).tap(); await sleep(700); s.tab = 'extra'
  const modal = () => s.page.locator('.mantine-Modal-content').count()
  const mr = await s.rect('.mantine-Modal-content')
  const where = async (x, y) => s.page.evaluate(([x, y]) => { const e = document.elementFromPoint(x, y); return e?.className + ' < ' + e?.parentElement?.className }, [x, y])
  await s.page.evaluate(() => { window.__ev = []; for (const t of ['pointerdown', 'touchstart', 'mousedown', 'click']) window.addEventListener(t, (e) => window.__ev.push(t + ':' + String(e.target.className).slice(0, 60)), true) })
  for (const [n, x, y] of [['幕(Modal の外)', 195, 12], ['Modal の題の所', 100, mr.top + 25], ['Modal の下の余白', 195, mr.bottom - 8]]) for (const mode of ['bar', 'sheet']) {
    if (!(await modal())) { await s.page.getByRole('button', { name: '棚の外' }).tap(); await sleep(700) }
    const c = await s.cell(2, 'qty'); await s.longPress(c.x, c.y); if (mode === 'sheet') { await s.pressBar('ほかの操作'); await sleep(350) }
    const has = !!(await s.bar()) + '/' + !!(await s.sheet()); const w = await where(x, y); await s.page.evaluate(() => { window.__ev.length = 0 })
    await s.tap(x, y); await sleep(500)
    console.log(dev, mode, n, '出ていた bar/sheet', has, '| 押した要素', w, '| 後 bar', !!(await s.bar()), 'sheet', !!(await s.sheet()), 'modal', await modal(), (await s.page.evaluate(() => window.__ev)).join(' '))
  }
  // フィル
  if (!(await modal())) { await s.page.getByRole('button', { name: '棚の外' }).tap(); await sleep(700) }
  for (let i = 0; i < 2; i++) {
    const base = await s.rows(); const c = await s.show(1, 'qty'); await s.tap(c.x, c.y); await sleep(500); const hs = await s.handles(); const f = hs.find((x) => x.cls.includes('--fill') && !/mark/.test(x.cls)); if (!f) { console.log('  フィルのつまみなし', JSON.stringify(hs)); break }
    const t = await s.cell(4, 'qty'); console.log('  つまみ', JSON.stringify(f), '相手', t && [t.x, t.y], await where(f.x, f.y))
    await s.drag({ x: f.x, y: f.y }, { x: f.x, y: t.y }, { wait: 180, steps: 12, release: false }); await s.shot('08b-fill-' + i); await s.send('touchEnd', []); await sleep(300)
    console.log('  フィル', diffRows(base, await s.rows()).join(' ')); 
  }
  await s.context.close()
}
await b.close()
