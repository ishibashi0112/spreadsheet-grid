// 途中の邪魔: バー/シートを開いたまま行が動く・減る・外れる、編集中の長押し
import { chromium, devices, open, sleep, done, check } from './lib.mjs';
const b = await chromium.launch();
const only = process.argv[2];
const diff = (a, z) => { const m = new Map(a.map((r) => [r.id, r])); const out = []; for (const r of z) { const o = m.get(r.id); if (!o) { out.push('+' + r.id); continue; } for (const k of Object.keys(r)) if (r[k] !== o[k]) out.push(`${r.id}.${k}: ${JSON.stringify(o[k])}→${JSON.stringify(r[k])}`); } for (const r of a) if (!z.some((x) => x.id === r.id)) out.push('-' + r.id); return out; };
const run = async (name, url, f) => { if (only && !name.includes(only)) return; console.log('--- ' + name); const t = await open(b, devices['Pixel 7'], url); await t.toLines(); try { await f(t); } catch (e) { console.log('ERR', e.message.slice(0, 300)); } if (t.page.logs.length) console.log('LOGS', t.page.logs.slice(0, 3)); await t.ctx.close(); };
const long = async (t, k, col, sec = 'lines') => { const c = await t.show(sec, k, col); await t.long(c.x, c.y); };
const ch = {
  '上に行が増える': () => window.__app.setLines((r) => [{ ...r[0], id: 'new-1', name: '新着' }, { ...r[0], id: 'new-2', name: '新着2' }, ...r]),
  '並び替わる': () => window.__app.setLines((r) => [...r].reverse()),
  'その行が消える': () => window.__app.setLines((r) => r.filter((x) => x.id !== 'J10001-4')),
  '2件に減る': () => window.__app.setLines((r) => r.slice(0, 2)),
  '0件に': () => window.__app.setLines([]),
  '別の受注の明細': () => window.__app.openOrder('J10007'),
  '読み取り専用に': () => window.__app.setLineReadOnly(true),
  '値だけ届く': () => window.__app.setLines((r) => r.map((x) => ({ ...x, memo: '届いた' }))),
};
for (const [what, fn] of Object.entries(ch)) for (const place of ['bar', 'sheet']) await run(`${what}/${place}`, '/?edit=cell', async (t) => {
  await long(t, 'J10001-4', '品名'); const was = await t.bar(); if (!was) throw new Error('バーが出ない');
  if (place === 'sheet') { await t.press('bar', 'ほかの操作'); await sleep(300); }
  await t.page.evaluate(fn); await sleep(350);
  const before = await t.lines(); const now = await t[place]();
  const it = now?.items.find((i) => i.t === '消す');
  let d = null; if (it && !it.dis) { await t.tap(it.x, it.y); await sleep(300); d = diff(before, await t.lines()); }
  const okRow = d === null || d.length === 0 || (d.length === 1 && d[0].startsWith('J10001-4.name'));
  check(`${what}/${place}`, okRow, { 開いたまま: !!now, 消すの結果: d, sel: (await t.sel('lines'))?.[0]?.range });
});
await run('長押し中に行が動く', '/?edit=cell', async (t) => { const c = await t.show('lines', 'J10001-4', '品名'); await t.send('touchStart', [[c.x, c.y]]); await sleep(250); await t.page.evaluate(() => window.__app.setLines((r) => [{ ...r[0], id: 'new-1', name: '新着' }, ...r])); await sleep(400); await t.send('touchEnd', []); await sleep(400); console.log('sel', JSON.stringify(await t.sel('lines')), await t.page.evaluate(() => window.__app.getLines()[3].id), !!(await t.bar())); });
await run('つまみを引く途中で行が減る', '/?edit=cell', async (t) => { const c = await t.show('lines', 'J10001-3', '品名'); await t.tap(c.x, c.y); const h = (await t.handles()).find((x) => /--end/.test(x.c)); await t.send('touchStart', [[h.x, h.y]]); await sleep(50); for (let i = 1; i <= 5; i++) { await t.send('touchMove', [[h.x, h.y + i * 14]]); await sleep(20); } await t.page.evaluate(() => window.__app.setLines((r) => r.slice(0, 2))); await sleep(200); for (let i = 6; i <= 9; i++) { await t.send('touchMove', [[h.x, h.y + i * 14]]); await sleep(20); } await t.send('touchEnd', []); await sleep(300); console.log('sel', JSON.stringify(await t.sel('lines'))); check('落ちない', t.page.logs.length === 0); });
await run('フィルを引く途中で並び替わる', '/?edit=cell', async (t) => { const c = await t.show('lines', 'J10001-3', '品名'); await t.tap(c.x, c.y); const h = (await t.handles()).find((x) => /--fill/.test(x.c)); await t.send('touchStart', [[h.x, h.y]]); await sleep(180); for (let i = 1; i <= 5; i++) { await t.send('touchMove', [[h.x, h.y + i * 14]]); await sleep(20); } await t.page.evaluate(() => window.__app.setLines((r) => [...r].reverse())); await sleep(200); const before = await t.lines(); for (let i = 6; i <= 8; i++) { await t.send('touchMove', [[h.x, h.y + i * 14]]); await sleep(20); } await t.send('touchEnd', []); await sleep(400); console.log('書かれた所', diff(before, await t.lines())); });
await run('タブで外れる', '/?edit=cell', async (t) => { await long(t, 'J10001-4', '品名'); await t.press('bar', 'ほかの操作'); await sleep(300); await t.page.evaluate(() => window.__app.setTab('summary')); await sleep(300); check('シートが残らない', !(await t.sheet()) && !(await t.page.evaluate(() => document.querySelector('[class*="ssg-touch"]')))); await t.page.evaluate(() => window.__app.setTab('orders')); await sleep(900); await t.toLines(); await long(t, 'J10001-2', '品名'); check('戻ってからも長押しできる', !!(await t.bar())); });
await run('隠して出す', '/?edit=cell', async (t) => { await long(t, 'J10001-4', '品名'); await t.page.evaluate(() => { document.querySelector('#lines').style.display = 'none'; }); await sleep(400); console.log('隠した間のバー', !!(await t.bar()), JSON.stringify(await t.page.evaluate(() => { const e = document.querySelector('.ssg-touch-bar'); return e && e.getBoundingClientRect(); }))); await t.shot('05-hidden'); await t.page.evaluate(() => { document.querySelector('#lines').style.display = ''; }); await sleep(400); await long(t, 'J10001-2', '品名'); check('出し直した後の長押し', !!(await t.bar())); });
await run('touch を外す', '/?edit=cell', async (t) => { await long(t, 'J10001-4', '品名'); await t.page.evaluate(() => window.__app.setTouch(false)); await sleep(400); console.log('touch=false にした直後: bar', !!(await t.bar()), 'つまみ', (await t.handles()).filter((h) => /handle--/.test(h.c)).length); await long(t, 'J10001-6', '品名'); console.log('長押し後 bar', !!(await t.bar()), 'menu', await t.page.evaluate(() => !!document.querySelector('.ssg-menu-panel, .ssg-context-menu, [role=menu]'))); await t.page.keyboard.press('Escape'); await t.page.evaluate(() => window.__app.setTouch(true)); await sleep(400); await long(t, 'J10001-2', '品名'); check('もう一度入れる', !!(await t.bar())); });
await b.close(); console.log('end'); process.exit(0);
