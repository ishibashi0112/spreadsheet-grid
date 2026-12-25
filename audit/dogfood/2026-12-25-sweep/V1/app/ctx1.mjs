import { start, done, log, cell, ms, FW } from './h.mjs';
for (const mode of (process.argv[2] ?? 'skeleton,keep').split(',')) for (const item of (process.argv[3] ?? '内容を消す,貼り付け').split(',')) {
  const { page, errs, close } = await start();
  await page.evaluate((mode) => {
    window.srv = Array.from({ length: 50 }, (_, i) => ({ id: i + 1, name: 'n' + (i + 1), qty: i }));
    window.upd = []; window.delay = 0;
    const ds = { getRows: async (p) => { const d = window.delay; if (d) await new Promise((r) => setTimeout(r, d)); const s = p.startRow ?? p.request?.startRow ?? 0, e = p.endRow ?? p.request?.endRow ?? 100; return { rows: window.srv.slice(s, e).map((r) => ({ ...r })), totalRowCount: window.srv.length }; }, updateRows: async (p) => { window.upd.push(JSON.stringify(p)); return {}; } };
    window.mount('g', { dataSource: ds, rows: [], rowKeyGetter: (r) => r.id, serverSideRefetch: mode, enableContextMenu: 'standard', columns: [{ key: 'name', title: '名前', width: 160, editable: true }, { key: 'qty', title: '数', width: 100, editable: true }] });
  }, mode);
  await ms(page, 500);
  await page.evaluate(() => navigator.clipboard?.writeText('PASTED'));
  await cell(page, 3, 'name').click({ button: 'right' }); await ms(page, 150);
  // サーバーで先頭に 2 行増え、取り直す(4 番の行 = id 4 は 5 番目へ)
  await page.evaluate(() => { window.srv = [{ id: 101, name: 'x1', qty: 0 }, { id: 102, name: 'x2', qty: 0 }, ...window.srv]; window.grids.g.h.refreshServerSide(); });
  await ms(page, 500);
  const open = await page.locator('.ssg-menu-panel').count();
  const txt = await cell(page, 3, 'name').textContent();
  let clicked = false;
  if (open) { const it = page.locator('.ssg-menu-panel [role=menuitem]', { hasText: item }).first(); if (await it.isEnabled()) { await it.click(); clicked = true; } }
  await ms(page, 400);
  log(mode, item, { open, clicked, row3: txt, upd: await page.evaluate(() => window.upd.map((s) => s.slice(0, 260))), clip: await page.evaluate(() => navigator.clipboard?.readText()), errs });
  await close();
}
await done();