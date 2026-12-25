// 右クリックのメニュー: 表の最後の行を自分で消す・グループを閉じる・貼り付け待ちの間に行が減る
import { start, done, log, cell, ms, FW } from './h.mjs';
const mk = (extra = '') => `(() => { const rows = Array.from({ length: 6 }, (_, i) => ({ id: i + 1, name: 'n' + (i + 1), qty: i, cat: i % 2 ? 'A' : 'B' }));
 window.mount('g', { rows, rowKeyGetter: (r) => r.id, enableContextMenu: 'standard', createRow: () => ({ id: Math.random(), name: 'NEW' }), columns: [{ key: 'name', title: '名前', width: 160, editable: true }, { key: 'qty', title: '数', width: 100, editable: true }${extra}] }); })()`;
{ const { page, errs, close } = await start(); await page.evaluate(mk());
  await cell(page, 5, 'name').click({ button: 'right' }); await ms(page, 200);
  await page.locator('.ssg-menu-panel [role=menuitem]', { hasText: '行を削除' }).click(); await ms(page, 400);
  log('最後の行を自分で消す', { grid: await page.locator('.ssg-root').count(), rows: await page.evaluate(() => window.grids.g.rowsNow.length), errs }); await close(); }
{ const { page, errs, close } = await start(); await page.evaluate(mk(", { key: 'cat', title: '分類', width: 80, rowGroup: true }"));
  await cell(page, 7, 'name').click({ button: 'right' }); await ms(page, 200);
  await page.evaluate(() => window.grids.g.h.collapseAllGroups()).catch((e) => log(e.message.slice(0, 90))); await ms(page, 400);
  log('グループを閉じる(ハンドル)', { grid: await page.locator('.ssg-root').count(), handle: await page.evaluate(() => !!window.grids.g.h), errs }); 
  if (await page.locator('.ssg-root').count()) { await page.evaluate(() => { try { window.grids.g.setRows((p) => p.map((r) => ({ ...r, name: 'Z' }))); } catch (e) { window.e2 = e.message; } }); await ms(page, 300); log('その後に行を替える', { text: await page.locator('.ssg-body-row').first().textContent().catch(() => null), e2: await page.evaluate(() => window.e2) }); }
  await close(); }
{ const { page, errs, close } = await start(); await page.evaluate(mk());
  await cell(page, 5, 'name').click({ button: 'right' }); await ms(page, 200);
  await page.evaluate(() => window.grids.g.h.applyState({ filters: { globalText: 'n1' } })).catch((e) => log(e.message.slice(0, 90))); await ms(page, 400);
  log('全体の検索で 1 行に', { grid: await page.locator('.ssg-root').count(), errs }); await close(); }
await done();