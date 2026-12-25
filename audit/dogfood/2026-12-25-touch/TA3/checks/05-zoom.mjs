// ピンチで拡大した画面での指の操作(小さい表を拡大して見る場面)
import { launch, open, shot, cellAt, marks, bar, sheet, btn, tapBtn, done, sel, sleep, rows, diff, scroll, check } from './lib.mjs'
const b = await launch()
const { page, f } = await open(`tab=shift`, { viewport: { width: 390, height: 844 } })
const r0 = await rows(page)
await page.evaluate(() => document.querySelector('.ssg-scroll-container').scrollTo(240, 0)); await sleep(300)
const p1 = await cellAt(page, 4, 'd3'), p2 = await cellAt(page, 9, 'd4')
await f.send('touchStart', [{ x: p1.x, y: p1.y, id: 1 }, { x: p2.x, y: p2.y, id: 2 }]); await sleep(30)
for (let i = 1; i <= 10; i++) { await f.send('touchMove', [{ x: p1.x, y: p1.y - i * 3, id: 1 }, { x: p2.x, y: p2.y + i * 3, id: 2 }]); await sleep(16) } await f.send('touchEnd', []); await sleep(500)
const vv = () => page.evaluate(() => ({ s: visualViewport.scale, x: visualViewport.offsetLeft, y: visualViewport.offsetTop, w: visualViewport.width, h: visualViewport.height, iw: innerWidth, ih: innerHeight }))
let v = await vv(); console.log(v)
const to = (p) => ({ x: p.x - v.x, y: p.y - v.y })
// 拡大した所にあるセルを選ぶ
const vis = await page.evaluate(() => { const v = visualViewport; const out = []; for (const e of document.querySelectorAll('.ssg-body-cell[data-ssg-col-key^=d]')) { const b = e.getBoundingClientRect(); if (b.left > v.offsetLeft + 10 && b.right < v.offsetLeft + v.width - 10 && b.top > v.offsetTop + 60 && b.bottom < v.offsetTop + v.height - 60) out.push([Number(e.closest('[data-row-key]').dataset.rowKey), e.dataset.ssgColKey]) } return out }); console.log(vis.slice(0, 12).join(' '))
await page.evaluate(() => window.addEventListener('pointerdown', (e) => window.__t.log.push(['pd', e.clientX, e.clientY, e.target.className]), true))
let c = await cellAt(page, ...vis[0]); await f.tap(to(c)); console.log(c.x, c.y, await page.evaluate(() => window.__t.log.at(-2))); console.log('tap 7,d3 →', await sel(page)); let m = await marks(page); console.log(m)
const inView = (r) => r && r.l >= v.x - 1 && r.r <= v.x + v.w + 1 && r.t >= v.y - 1 && r.b <= v.y + v.h + 1
await f.drag(to(m.end), to(await cellAt(page, vis[0][0] + 1, vis[0][1]))); console.log('つまみで広げた', await sel(page)); check('拡大中もつまみが指に付く', /^(\d+),(\d+)-(\d+),\2$/.test(await sel(page)), await sel(page))
await f.press(to(await cellAt(page, ...vis[0]))); let bb = await bar(page); check('拡大中の長押しでバーが出る', !!bb); check('バーが見えている範囲の中', inView(bb), [bb, v]); await shot(page, 'zoom-bar')
if (bb) { const x = await btn(page, 'ほかの操作', '.ssg-touch-bar'); console.log('› の位置', x, 'inView', x && x.x < v.x + v.w && x.y < v.y + v.h); await page.evaluate(() => [...document.querySelectorAll('.ssg-touch-bar button')].at(-1).click()); await sleep(500); const s = await sheet(page); v = await vv(); check('シートが見えている範囲の中', inView(s), [s && { t: s.t, b: s.b, l: s.l, r: s.r }, v]); await shot(page, 'zoom-sheet') }
check('値', diff(r0, await rows(page)).length === 0)
await done(b)
