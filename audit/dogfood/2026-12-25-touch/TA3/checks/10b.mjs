import { launch, open, done, sleep } from './lib.mjs'
const b = await launch()
for (const [name, opened, wait, stg] of [['開いて 0.7 秒', true, 700], ['開いて 3 秒', true, 3000], ['開いて 0.7 秒・scrollTo なし', true, 700, 1]]) for (const q of ['touch=1', 'touch=0', 'touch=1&tab=sales']) {
  const { page, f, ctx } = await open(`tab=sales&n=400&${q}`, { viewport: { width: 390, height: 844 } })
  if (opened) { const dt = await page.evaluate(() => { const e = document.querySelector('.ssg-detail-toggle'); const q = e.getBoundingClientRect(); return { x: q.x + q.width / 2, y: q.y + q.height / 2 } }); await f.tap(dt) } await sleep(wait)
  if (!stg) { await page.evaluate(() => { for (const e of document.querySelectorAll('.ssg-scroll-container')) e.scrollTo(0, 0) }); await sleep(300) }
  await page.evaluate(() => { window.__s = []; const e = document.querySelector('.ssg-scroll-container'); for (const t of ['pointercancel', 'touchcancel', 'touchstart', 'touchend', 'pointerdown']) window.addEventListener(t, (x) => window.__s.push(t), true); e.addEventListener('scroll', () => window.__s.push(Math.round(e.scrollTop))) })
  const p = await page.evaluate(() => { const e = document.querySelector('.lines .ssg-body-cell[data-ssg-col-key=item]'); const q = e.getBoundingClientRect(); return { x: q.x + q.width / 2, y: Math.min(700, q.y + q.height / 2) } })
  await f.drag(p, { x: p.x, y: p.y - 200 }, { steps: 8, dt: 16 }); await sleep(600)
  console.log(name, q, await page.evaluate(() => JSON.stringify(window.__s)))
  await ctx.close()
}
await done(b)
