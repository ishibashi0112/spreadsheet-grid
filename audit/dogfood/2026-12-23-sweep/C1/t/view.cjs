const { open, ok, done } = require('./lib.cjs');
(async () => {
  const g = await open(); const { page } = g; await page.addInitScript(() => { window.print = () => { (window.top.__frames ??= []).push(document.documentElement.outerHTML); }; }); await page.reload(); await page.waitForSelector('.ssg-body-cell'); await g.wait(500); const rows = await g.rows(); const keys = () => page.evaluate(() => window.__app.grid.current.getExportData({ scope: 'view', includeRowKeys: true }).rowKeys);
  await page.locator('label', { hasText: '確認' }).first().click();
  const eq = async (n, f) => { const k = await keys(); const e = rows.filter(f).map((r) => r.id); ok(n + ` (${e.length})`, JSON.stringify(k) === JSON.stringify(e), [k.length, e.length, k.slice(0, 5), e.slice(0, 5)]); };
  // 見出しの欄
  const hf = (c) => page.locator(`[data-ssg-header-filter-key="${c}"] input`).first();
  await hf('qty').click(); await page.keyboard.type('>50'); await page.keyboard.press('Enter'); await g.wait(500); await eq('見出しの欄 qty>50', (r) => r.qty > 50);
  await hf('title').click(); await page.keyboard.insertText('在庫'); await g.wait(600); await eq('+ title 在庫', (r) => r.qty > 50 && r.title.includes('在庫'));
  // AI が自前の絞り込みを足す(refine)
  const v = await g.tool('set_view', { mode: 'refine', filters: [], customFilters: [{ column: 'rank', value: ['A', 'B'] }], sort: null, search: null, show: [], hide: [], pin: null, order: null }); console.log('  set_view', JSON.stringify(v).slice(0, 400)); await g.wait(300); await eq('+ AI の rank A/B', (r) => r.qty > 50 && r.title.includes('在庫') && ['A', 'B'].includes(r.customer?.rank));
  // 詳細フィルター
  const af = await g.tool('set_advanced_filter', { filter: { join: 'or', items: [{ column: 'status', op: 'anyOf', value: null, to: null, values: ['won'] }, { column: 'price', op: 'greaterThan', value: '15000', to: null, values: null }] } }); console.log('  adv', JSON.stringify(af).slice(0, 300)); await g.wait(300);
  await eq('+ 詳細フィルター', (r) => r.qty > 50 && r.title.includes('在庫') && ['A', 'B'].includes(r.customer?.rank) && (r.status === 'won' || r.price > 15000)); await page.locator('button', { hasText: '詳細フィルター' }).first().click(); await g.wait(500); await g.shot('adv'); console.log('  チップ', await page.locator('.ssg-filter-chip').allInnerTexts().catch(() => []));
  await page.keyboard.press('Escape'); const gv = await g.tool('get_view', {}); console.log('  get_view', JSON.stringify(gv).slice(0, 1500));
  // 人が自前のフィルター画面で外す → 編集 → 印刷
  const cur = await keys(); if (cur.length) { await g.focus(cur[0], 'owner'); await page.keyboard.press('F2'); await g.wait(80); await page.keyboard.press('Control+a'); await page.keyboard.insertText('伊藤'); await g.wait(120); await g.key('Enter'); ok('絞り込み中の編集', (await g.row(cur[0])).owner?.name === '伊藤'); }
  await page.locator('button', { hasText: '印刷' }).click(); await g.wait(2500); const fr = await page.evaluate(() => window.__frames); const h = fr.at(-1) ?? ''; console.log('  印刷', JSON.stringify(await g.events('print')), h.length, h.replace(/<style[\s\S]*?<\/style>/g, '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').slice(0, 900)); require('fs').writeFileSync('/tmp/sweep/apps/C1/shots/print.html', h);
  if (h) { const p2 = await page.context().newPage(); await p2.setViewportSize({ width: 1120, height: 700 }); await p2.setContent(h); await p2.screenshot({ path: '/tmp/sweep/apps/C1/shots/print.png' }); await p2.close(); }
  await done(g);
})().catch((e) => { console.log(e); process.exit(1); });
