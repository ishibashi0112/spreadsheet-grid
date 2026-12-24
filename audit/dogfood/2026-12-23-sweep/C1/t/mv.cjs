const { chromium } = require('playwright');
(async () => { const b = await chromium.launch(); const c = await b.newContext({ viewport: { width: 1000, height: 700 } }); await c.grantPermissions(['clipboard-read', 'clipboard-write']);
 for (const v of (process.argv[2] ?? '110,112,202,210,260,270').split(',')) { const page = await c.newPage(); const logs = []; page.on('pageerror', (e) => logs.push(e.message)); page.on('console', (m) => ['error', 'warning'].includes(m.type()) && logs.push(m.text().slice(0, 200)));
  await page.goto('http://localhost:5623/?v=' + v); await page.waitForSelector('.ssg-body-cell', { timeout: 60000 }); await page.waitForTimeout(400);
  const st = () => page.evaluate(() => { const c = app.ref.current.getChanges(); return { t: app.rows.find((r) => r.id === 'r2')?.t ?? '(行なし)', rows: c.rows.map((r) => [r.rowKey, r.columnKeys.join(), r.original.t]), add: c.added.length, rem: c.removed.length }; });
  const run = async (f) => { await page.evaluate(f); await page.waitForTimeout(150); return JSON.stringify(await st()); };
  console.log('== v' + v);
  await run(() => app.ref.current.applyRows((p) => p.map((r) => (r.id === 'r2' ? { ...r, t: 'EDITED' } : r))));
  console.log(' 直す   ', JSON.stringify(await st())); console.log(' 消す   ', await run(() => app.ref.current.applyRows((p) => p.filter((r) => r.id !== 'r2'))));
  console.log(' 取消   ', await run(() => app.ref.current.revertChanges())); console.log(' undo1  ', await run(() => app.ref.current.undo())); console.log(' undo2  ', await run(() => app.ref.current.undo())); console.log(' undo3  ', await run(() => app.ref.current.undo()));
  // (B) 複数選択へ [object Object]
  const g = (col, row) => page.locator(`.ssg-body-row[data-row-key="${row}"] [data-ssg-col-key="${col}"]`).first();
  for (const [dst, off] of [['tags', 1], ['t', 2], ['n', 3], ['sel', 4], ['d', 5]]) { await page.evaluate(() => app.setRows((r) => r.map((x) => ({ ...x, t: '', n: null, tags: x.id === 'r1' ? [] : ['a'], sel: null, d: null })))); await page.waitForTimeout(100);
   await page.evaluate(() => navigator.clipboard.writeText('-')); await g('o', 'r1').click(); await page.keyboard.press('Control+c'); await page.waitForTimeout(300); await g(dst, 'r1').click(); await page.keyboard.press('Control+v'); await page.waitForTimeout(250); await g(dst, 'r2').click(); await page.keyboard.press('Control+v'); await page.waitForTimeout(250);
   console.log(' 貼り付け→' + dst, JSON.stringify(await page.evaluate((d) => app.rows.slice(0, 2).map((r) => r[d]), dst))); }
  await page.evaluate(() => app.setRows((r) => r.map((x) => ({ ...x, tags: x.id === 'r1' ? [] : ['a'], t: '' })))); await g('o', 'r1').click(); await g('tags', 'r2').click({ modifiers: ['Shift'] }); await page.keyboard.press('Control+r'); await page.waitForTimeout(200); console.log(' Ctrl+R obj→tags', JSON.stringify(await page.evaluate(() => app.rows.slice(0, 2).map((r) => r.tags))));
  if (logs.length) console.log(' logs', [...new Set(logs)].slice(0, 3)); await page.close(); }
 await b.close(); })().catch((e) => { console.log(e); process.exit(1); });
