import { launch, open, done, sleep } from './lib.mjs'
const b = await launch()
for (const q of ['touch=1', 'touch=0']) {
  const { page, f, ctx } = await open(`tab=sales&n=400&${q}`, { viewport: { width: 390, height: 844 } })
  const dt = await page.evaluate(() => { const e = document.querySelector('.ssg-detail-toggle'); const q = e.getBoundingClientRect(); return { x: q.x + q.width / 2, y: q.y + q.height / 2 } }); await f.tap(dt); await sleep(1500)
  await page.evaluate(() => { window.__s = []; document.addEventListener('scroll', (x) => window.__s.push((x.target.className || x.target.nodeName) + ':' + Math.round(x.target.scrollTop ?? scrollY)), true) })
  for (let k = 0; k < 3; k++) { const p = await page.evaluate(() => { const e = document.querySelector('.lines .ssg-body-cell[data-ssg-col-key=item]'); const q = e.getBoundingClientRect(); return { x: q.x + q.width / 2, y: q.y + q.height / 2 } })
  await f.drag(p, { x: p.x, y: p.y - 100 }, { steps: 8, dt: 16 }); await sleep(600)
  console.log(q, k, await page.evaluate(() => JSON.stringify([...new Set(window.__s.splice(0))]))) }
  console.log(await page.evaluate(() => { const out = []; let e = document.querySelector('.lines .ssg-body-cell[data-ssg-col-key=item]'); while (e) { const c = getComputedStyle(e); if (e.scrollHeight > e.clientHeight + 0 && /auto|scroll|hidden/.test(c.overflowY)) out.push([e.className || e.nodeName, e.scrollHeight, e.clientHeight, c.overflowY, c.overscrollBehaviorY]); e = e.parentElement } return out }))
  await ctx.close()
}
await done(b)
