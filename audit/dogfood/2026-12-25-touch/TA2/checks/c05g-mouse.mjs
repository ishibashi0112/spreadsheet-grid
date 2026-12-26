// 比べる: touch なしのマウスで、下端の近くの行の小さな四角を右へ / 範囲を右へ
import { chromium, sleep } from './lib.mjs';
const b = await chromium.launch();
const diff = (a, z) => { const d = {}; z.forEach((r, i) => { for (const k of Object.keys(r)) if (r[k] !== a[i][k]) (d[k] ??= []).push(r.id.split('-')[1]); }); return d; };
for (const at of ['下端', '中ほど']) for (const how of ['fill', 'range']) { const ctx = await b.newContext({ viewport: { width: 1100, height: 839 } }); const page = await ctx.newPage(); await page.goto('http://localhost:7120/?edit=cell&touch=0'); await sleep(1500); await page.evaluate(() => document.querySelector('#lines').scrollIntoView()); await sleep(300);
  await page.evaluate(() => { document.querySelector('#lines .ssg-scroll-container').scrollTop = 18; }); await sleep(300); const { cells, bottom } = await page.evaluate(() => ({ bottom: document.querySelector('#lines .ssg-scroll-container').getBoundingClientRect().bottom, cells: [...document.querySelectorAll('#lines [data-row-key] [role=gridcell]')].filter((e) => e.textContent.startsWith('P-')).map((e) => { const r = e.getBoundingClientRect(); return [r.x + r.width / 2, r.y, r.bottom, e.textContent]; }) }));
  const vis = cells.filter((c) => c[2] < bottom); const c = at === '下端' ? vis.at(-1) : vis[2]; const y = Math.min((c[1] + c[2]) / 2, bottom - 6); const a = await page.evaluate(() => window.__app.getLines()); let p = [c[0], y];
  if (how === 'fill') { await page.mouse.click(c[0], y); await sleep(300); p = await page.evaluate(() => { const r = document.querySelector('#lines .ssg-fill-handle').getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; }); }
  await page.mouse.move(...p); await page.mouse.down(); for (let i = 1; i <= 40; i++) { await page.mouse.move(p[0] + (130 * i) / 40, p[1]); await sleep(20); } await page.mouse.up(); await sleep(400);
  console.log('マウス', at, how, c[3], 'y', p[1], '下端', bottom, how === 'fill' ? JSON.stringify(diff(a, await page.evaluate(() => window.__app.getLines()))) : JSON.stringify((await page.evaluate(() => window.__app.lines.current.getSelectionRanges()))[0].range)); await ctx.close(); }
await b.close(); process.exit(0);
