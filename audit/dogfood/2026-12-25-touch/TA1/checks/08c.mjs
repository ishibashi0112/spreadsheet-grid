import { launch, open, sleep, diffRows, devices } from './lib.mjs'
const b = await launch()
const openM = async (s) => { if (!(await s.page.locator('.mantine-Modal-content').count())) { await s.page.getByRole('button', { name: '棚の外' }).tap(); await sleep(700) } s.tab = 'extra' }
// Escape のあとのフィル
{ const s = await open(b, {}); await openM(s)
  for (let i = 0; i < 4; i++) { const esc = i % 2 === 0
    await s.page.evaluate(() => window.extra.grid.setCellValues([1, 2, 3, 4].map((n) => ({ rowKey: n, columnKey: 'qty', value: n * 10 })))); await sleep(200)
    if (esc) { const c = await s.show(4, 'qty'); await s.longPress(c.x, c.y); await s.page.keyboard.press('Escape'); await sleep(300) }
    const base = await s.rows(); const c = await s.show(1, 'qty'); await s.tap(c.x, c.y); await sleep(450); const f = (await s.handles()).find((x) => x.cls.includes('--fill') && !/mark/.test(x.cls)); const t = await s.cell(3, 'qty')
    await s.drag({ x: f.x, y: f.y }, { x: f.x, y: t.y }, { wait: 180, steps: 12 }); await sleep(300); console.log('Escape の後?', esc, 'つまみ', Math.round(f.x), Math.round(f.y), 'フィル', diffRows(base, await s.rows()).join(' ')) }
  // 縦に払う
  const a = await s.scroll(); const c = await s.show(4, 'item'); await s.drag(c, { x: c.x, y: c.y - 120 }, { steps: 8 }); await sleep(500); console.log('払う', JSON.stringify(a), '→', JSON.stringify(await s.scroll()), '例外', s.errors.join())
  // placeholder
  console.log('placeholder', JSON.stringify(await s.page.evaluate(() => { const o = {}; for (const [k, q] of [['grid', '.mantine-Modal-content .ssg-root input'], ['mantine', 'input[placeholder=作業者]']]) { const e = document.querySelector(q); o[k] = [e?.className, e && getComputedStyle(e, '::placeholder').color, e && getComputedStyle(e).color] } return o })))
  await s.context.close() }
// マウスで右クリックのメニューを出して Modal の外を押す(今までの動き)
{ const s = await open(b, { device: { viewport: { width: 1000, height: 700 } }, query: '?touch=0' }); await s.page.getByRole('button', { name: '棚の外' }).click(); await sleep(700); s.tab = 'extra'; const m = s.page.mouse
  let c = await s.cell(2, 'qty'); await m.click(c.x, c.y, { button: 'right' }); await sleep(300); console.log('マウス menu', await s.page.locator('[role=menu]').count()); await m.click(20, 650); await sleep(500); console.log('  外をクリック → menu', await s.page.locator('[role=menu]').count(), 'modal', await s.page.locator('.mantine-Modal-content').count()) }
// アプリの検索欄を触った: シートの外でアプリのボタンを押すとどうなるか(主の表)
{ const s = await open(b, {}); let c = await s.show('E3', 'counted'); await s.longPress(c.x, c.y); await s.pressBar('ほかの操作'); await sleep(350)
  const tabr = await s.page.getByRole('tab', { name: '西倉庫' }).boundingBox(); await s.tap(tabr.x + 60, tabr.y + 12); await sleep(500); console.log('シートを開いたままアプリのタブを押す → 選ばれたタブ', await s.page.locator('[role=tab][aria-selected=true]').textContent(), 'sheet', !!(await s.sheet()))
  await s.page.getByRole('tab', { name: '東倉庫' }).tap(); await sleep(400)
  // シートの後ろの表のセルを押す
  c = await s.show('E3', 'counted'); await s.longPress(c.x, c.y); await s.pressBar('ほかの操作'); await sleep(350); const base = await s.rows(); const sh = await s.sheet(); await s.tap(180, sh.top - 40); await sleep(400); console.log('後ろの表を押す → sheet', !!(await s.sheet()), 'sel', await s.selection(), diffRows(base, await s.rows()).join())
  // チェックの列を押す
  await s.show('E2', 'checked'); c = await s.show('E3', 'checked'); await s.longPress(c.x, c.y); console.log('チェックの列の長押し', diffRows(base, await s.rows()).join() || '値は同じ', 'bar', !!(await s.bar())); await s.pressBar('ほかの操作'); await sleep(350)
  c = await s.cell('E1', 'checked'); await s.tap(c.x, c.y); await sleep(400); console.log('シートを開いたまま後ろのチェックを押す', diffRows(base, await s.rows()).join() || '値は同じ', 'sheet', !!(await s.sheet())) }
await b.close()
