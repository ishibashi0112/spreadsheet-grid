// 後から足した機能を実際に操作する(フィルハンドル・行ドラッグ・見出しのフィルター欄・ツリー・Ctrl+F・ページ送り)
import { open, sleep, waitReady, setFlag } from './lib.mjs';
const { browser, page, consoleMsgs } = await open('?rows=2000');
await waitReady(page);
await sleep(1500);
const cell = (rk, ck) => page.locator(`.ssg-body-row[data-row-key="${rk}"] .ssg-body-cell[data-ssg-col-key="${ck}"]`).first();
const rows = () => page.evaluate(() => window.__app.rows().slice(0, 12).map((r) => `${r.id}:${r.reorderPoint}`).join(' '));
const results = [];
// フィルハンドル
await setFlag(page, 'fillHandle', true); await sleep(1500);
await cell('SKU-00001', 'reorderPoint').click();
await page.keyboard.type('7'); await page.keyboard.press('Enter'); await sleep(300);
await cell('SKU-00001', 'reorderPoint').click(); await sleep(300);
const fh = page.locator('[class*=fill-handle]').first();
const fb = await fh.boundingBox();
const target = await cell('SKU-00005', 'reorderPoint').boundingBox();
if (fb && target) {
  await page.mouse.move(fb.x + fb.width / 2, fb.y + fb.height / 2);
  await page.mouse.down();
  await page.mouse.move(fb.x + fb.width / 2, target.y + target.height / 2, { steps: 12 });
  await sleep(300);
  await page.mouse.up();
  await sleep(600);
}
results.push(['fillHandle', await rows()]);
// 行ドラッグ
await setFlag(page, 'rowDrag', true); await sleep(1500);
const grip = page.locator('.ssg-body-row[data-row-key="SKU-00002"] [class*=row-drag]').first();
const gb = await grip.boundingBox();
const t6 = await page.locator('.ssg-body-row[data-row-key="SKU-00006"]').first().boundingBox();
if (gb && t6) {
  await page.mouse.move(gb.x + gb.width / 2, gb.y + gb.height / 2);
  await page.mouse.down();
  await page.mouse.move(gb.x + gb.width / 2, t6.y + t6.height - 4, { steps: 15 });
  await sleep(300);
  await page.mouse.up();
  await sleep(800);
}
results.push(['rowDrag', await page.evaluate(() => window.__app.rows().slice(0, 8).map((r) => r.id.slice(-2)).join(','))]);
results.push(['rowDrag log', await page.evaluate(() => window.__app.log.filter((l) => l.startsWith('rowMove')))]);
await setFlag(page, 'rowDrag', false);
// 見出しのフィルター欄
await setFlag(page, 'headerFilters', true); await sleep(1500);
const hfInput = page.locator('.ssg-header-filter-row [data-ssg-header-filter-key="qty"] input, .ssg-header-filter-cell[data-ssg-header-filter-key="qty"] input').first();
if (await hfInput.count()) { await hfInput.fill('>490'); await page.keyboard.press('Enter'); await sleep(1000); }
results.push(['headerFilters', await page.evaluate(() => ({ shown: window.__app.handle().getRowCounts().shown, filters: window.__app.handle().getState().filters.columnFilters }))]);
await page.evaluate(() => window.__app.handle().applyState({ filters: { globalText: '', columnFilters: {} } }));
await setFlag(page, 'headerFilters', false);
// ツリー
await setFlag(page, 'treeData', true); await sleep(1500);
const before = await page.evaluate(() => window.__app.handle().getRowCounts().shown);
await page.locator('.ssg-body-row[data-row-key="SKU-00001"] .ssg-tree-toggle').first().click(); await sleep(600);
results.push(['treeData', { before, afterToggle: await page.evaluate(() => window.__app.handle().getRowCounts().shown), log: await page.evaluate(() => window.__app.log.filter((l) => l.startsWith('tree'))) }]);
await setFlag(page, 'treeData', false);
// Ctrl+F
await setFlag(page, 'find', true); await sleep(1500);
await cell('SKU-00003', 'name').click();
await page.keyboard.press('Control+f'); await sleep(500);
await page.keyboard.type('品 1'); await sleep(1200);
results.push(['Ctrl+F', await page.evaluate(() => ({ bar: !!document.querySelector('.ssg-find-bar'), focusInBar: !!document.activeElement?.closest('.ssg-find-bar'), text: document.querySelector('.ssg-find-bar')?.textContent?.slice(0, 60) }))]);
await page.keyboard.press('Escape');
// ページ送り
await setFlag(page, 'pagination', true); await sleep(1500);
await page.locator('.ssg-pager-button--next').first().click(); await sleep(500);
results.push(['pager next', await page.evaluate(() => window.__app.handle().getPageInfo())]);
for (const r of results) console.log(r[0], '::', JSON.stringify(r[1]));
console.log('console', consoleMsgs);
await page.screenshot({ path: '/tmp/dogfood-lazy/shots/interact.png' });
await browser.close();
