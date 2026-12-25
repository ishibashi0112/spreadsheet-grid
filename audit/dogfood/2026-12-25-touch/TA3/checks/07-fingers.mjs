// 拡大していないページで: 引きながら別の指・フィル中に別の指・2 本指の長押し・連打
import { launch, open, cellAt, marks, bar, done, sel, sleep, rows, diff, check } from './lib.mjs'
const b = await launch()
const mk = async () => { const o = await open(`tab=${process.env.TAB ?? 'shift'}`, { viewport: { width: 390, height: 844 } }); await o.page.evaluate(() => document.querySelector('.ssg-scroll-container').scrollTo(240, 0)); await sleep(300); return o }
{ const { page, f, ctx } = await mk(); const r0 = await rows(page)
  await f.tap(await cellAt(page, 4, 'd3')); const e0 = (await marks(page)).end; const g = await cellAt(page, 8, 'd4'), o = await cellAt(page, 10, 'name')
  const at = (i) => ({ x: e0.x + (g.x - e0.x) * i / 10, y: e0.y + (g.y - e0.y) * i / 10, id: 1 })
  await f.send('touchStart', [{ x: e0.x, y: e0.y, id: 1 }]); for (let i = 1; i <= 5; i++) { await f.send('touchMove', [at(i)]); await sleep(16) }
  await f.send('touchStart', [at(5), { x: o.x, y: o.y, id: 2 }]); await sleep(60); for (let i = 6; i <= 10; i++) { await f.send('touchMove', [at(i), { x: o.x, y: o.y, id: 2 }]); await sleep(16) }
  await f.send('touchEnd', [at(10)]); await sleep(40); await f.send('touchEnd', []); await sleep(300); check('引きながら別の指: 範囲がつまみの指の所まで', /^3,5-[67],6$/.test(await sel(page)), await sel(page)); check('値', diff(r0, await rows(page)).length === 0); await ctx.close() }
{ const { page, f, ctx } = await mk(); const r0 = await rows(page)
  await f.tap(await cellAt(page, 4, 'd3')); const e = (await marks(page)).fill; const g = await cellAt(page, 7, 'd3'), o = await cellAt(page, 10, 'd4')
  await f.send('touchStart', [{ x: e.x, y: e.y, id: 1 }]); await sleep(180); for (let i = 1; i <= 6; i++) { await f.send('touchMove', [{ x: e.x + 20, y: e.y + (g.y - e.y) * i / 6, id: 1 }]); await sleep(16) }
  await f.send('touchStart', [{ x: e.x + 20, y: g.y, id: 1 }, { x: o.x, y: o.y, id: 2 }]); await sleep(700); console.log('  フィル中に別の指で長押し: バー', !!(await bar(page)), await sel(page))
  await f.send('touchEnd', [{ x: e.x + 20, y: g.y, id: 1 }]); await sleep(60); await f.send('touchEnd', []); await sleep(400); const d = diff(r0, await rows(page)); check('フィル中に別の指: d3 の 5〜7 行だけ', d.length > 0 && d.every((x) => /^[567]\.d3:/.test(x)), [d, await sel(page), !!(await bar(page))]); await ctx.close() }
{ const { page, f, ctx } = await mk(); const r0 = await rows(page); const p1 = await cellAt(page, 4, 'd3'), p2 = await cellAt(page, 5, 'd4')
  await f.send('touchStart', [{ x: p1.x, y: p1.y, id: 1 }, { x: p2.x, y: p2.y, id: 2 }]); await sleep(700); console.log('  2 本指で動かさず長押し: バー', !!(await bar(page)), await sel(page)); await f.send('touchEnd', []); await sleep(300); check('2 本指で値が変わらない', diff(r0, await rows(page)).length === 0); await ctx.close() }
{ const { page, f, ctx } = await mk(); const r0 = await rows(page); const c = await cellAt(page, 5, 'd3')
  for (let i = 0; i < 9; i++) { await f.down(c); await sleep(8); await f.up(); await sleep(25) } await sleep(400)
  console.log('  9 連打の後', await page.evaluate(() => [document.activeElement.tagName + '.' + document.activeElement.className, document.querySelectorAll('[role=listbox]').length, visualViewport.scale])); await page.keyboard.press('Escape'); await sleep(100); await page.keyboard.press('Escape'); check('連打で値が変わらない', diff(r0, await rows(page)).length === 0, diff(r0, await rows(page))); 
  // 違うセルをすばやく順に
  for (const k of [3, 6, 9, 4, 8, 5]) { const p = await cellAt(page, k, 'd4'); await f.down(p); await sleep(8); await f.up(); await sleep(30) } await sleep(300); check('すばやく順に押すと最後のセル', (await sel(page)) === '4,6-4,6', await sel(page)); const m = await marks(page); const q = await cellAt(page, 5, 'd4'); check('つまみも最後のセル', Math.abs(m.start?.x - q.l) < 8 && Math.abs(m.end?.y - q.b) < 8, [m, q])
  check('コンソール', page.msgs.length === 0, page.msgs); await ctx.close() }
await done(b)
