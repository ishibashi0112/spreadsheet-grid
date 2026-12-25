// K1: 標準の右クリックメニューを開いたまま、外から行が減る / 絞り込みで行が減ると表ごと落ちる
import { launch, BASE } from './run.mjs';
const { browser, context } = await launch();
for (const [label, cfg, how] of [
  ['最後の行を右クリック → 1 行減る', { rows: 5 }, () => { const v = window.__v3; v.host.setRows(v.rows().slice(0, 4)); }],
  ['最後の行を右クリック → フィルターで減る', { rows: 5 }, () => window.__v3.grid().applyState({ filters: { globalText: '名前1', columnFilters: {} } })],
  ['最後の行を右クリック → rows が空(読み直し)', { rows: 5 }, () => window.__v3.host.setRows([])],
  ['真ん中の行を右クリック → 1 行減る(まだ範囲内)', { rows: 5, mid: true }, () => { const v = window.__v3; v.host.setRows(v.rows().slice(0, 4)); }],
  ['ページ送り: 最後のページで 1 行減る', { rows: 7, pagination: 5, lastPage: true }, () => { const v = window.__v3; v.host.setRows(v.rows().slice(0, 6)); }],
  ['行グループ: 最後の行 → 1 行減る', { rows: 5, model: 'group' }, () => { const v = window.__v3; v.host.setRows(v.rows().slice(0, 4)); }],
  ['ツリー: 最後の行 → 1 行減る', { rows: 5, model: 'tree' }, () => { const v = window.__v3; v.host.setRows(v.rows().slice(0, 4)); }],
  ['見出し行つき', { rows: 5, model: 'label' }, () => { const v = window.__v3; v.host.setRows(v.rows().slice(0, 4)); }],
  ['入力行つき', { rows: 5, newRow: true }, () => { const v = window.__v3; v.host.setRows(v.rows().slice(0, 4)); }],
]) {
  const page = await context.newPage(); const errs = [];
  page.on('pageerror', (e) => errs.push(e.message));
  await page.goto(`${BASE}?cfg=${encodeURIComponent(JSON.stringify(cfg))}`);
  await page.waitForFunction(() => window.__ready === true && window.__v3.grid());
  if (cfg.lastPage) { await page.evaluate(() => window.__v3.grid().setPage(1)); await page.waitForTimeout(100); }
  const c = await page.evaluate((mid) => window.__v3.pickCell(mid ? 0.3 : 0.99, 0.2), cfg.mid);
  await page.mouse.click(c.x, c.y, { button: 'right' });
  await page.waitForSelector('[role="menu"]');
  await page.evaluate(how); await page.waitForTimeout(200);
  console.log(label, '| 行', c.k, '| 表が残っている:', await page.evaluate(() => document.querySelector('.ssg-root') !== null), '| メニュー:', await page.evaluate(() => document.querySelector('[role="menu"]') !== null), '|', errs[0] ?? '例外なし');
  await page.close();
}
await browser.close();