// 素の表で状態を作り、機能を 1 つずつ足して、表が作り直されないか・機能が効くかを見る
import { writeFileSync } from 'node:fs';
import { open, sleep, waitReady, markRoot, setFlag, SHOTS } from './lib.mjs';

const out = process.argv[2] ?? '/tmp/dogfood-lazy/swap.json';
const { browser, page, consoleMsgs, jsRequests } = await open('');
await waitReady(page);
await sleep(1500);
const cell = (rk, ck) => page.locator(`.ssg-body-row[data-row-key="${rk}"] .ssg-body-cell[data-ssg-col-key="${ck}"]`).first();

await markRoot(page, 'm1');
// 編集(元に戻すの履歴を作る)
await cell('SKU-00005', 'qty').click();
await page.keyboard.type('123');
await page.keyboard.press('Enter');
await sleep(500);
// 範囲を選ぶ
await cell('SKU-00006', 'qty').click();
await cell('SKU-00008', 'unitPrice').click({ modifiers: ['Shift'] });
// 列幅
await page.evaluate(() => window.__app.handle().applyState({ columnWidths: { name: 260 } }));
// スクロール
await page.evaluate(() => window.__app.handle().setScrollPosition({ top: 1800, left: 120 }));
await sleep(800);

const snap = async (label) => {
  return page.evaluate((label) => {
    const h = window.__app.handle();
    const root = document.querySelector('.ssg-root');
    return {
      label,
      handle: !!h,
      mark: root?.getAttribute('data-dogfood-mark') ?? null,
      active: h?.getActiveCell() ?? null,
      selection: h?.getSelection() ?? null,
      scroll: h?.getScrollPosition() ?? null,
      canUndo: h?.canUndo() ?? null,
      nameWidth: h?.getState().columnWidths?.name ?? null,
      qty5: window.__app.rows()[4].qty,
      focusIn: root?.contains(document.activeElement) ?? false,
      loadingClass: root?.className.includes('loading') ?? null,
    };
  }, label);
};

const checks = {
  find: async () => {
    await page.evaluate(() => window.__app.handle().openFind({ query: '工具の品 11' }));
    await sleep(1200);
    const r = await page.evaluate(() => ({ bar: !!document.querySelector('.ssg-find-bar'), marks: document.querySelectorAll('.ssg-find-mark').length }));
    await page.evaluate(() => window.__app.handle().closeFind());
    return r;
  },
  pagination: async () => page.evaluate(() => ({ info: window.__app.handle().getPageInfo(), pager: !!document.querySelector('[class*=pager]') })),
  columnGroups: async () => page.evaluate(() => document.querySelectorAll('.ssg-col-group-cell').length),
  totalRow: async () => page.evaluate(() => ({ rows: document.querySelectorAll('.ssg-total-row').length, text: document.querySelector('.ssg-total-row')?.textContent?.slice(0, 80) })),
  fillHandle: async () => page.evaluate(() => document.querySelectorAll('[class*=fill-handle]').length),
  rowDrag: async () => page.evaluate(() => document.querySelectorAll('[class*=row-drag]').length),
  contextMenu: async () => {
    await cell('SKU-00003', 'name').click({ button: 'right' });
    await sleep(800);
    const items = await page.evaluate(() => [...document.querySelectorAll('[role=menuitem]')].map((e) => e.textContent.trim()).slice(0, 20));
    await page.keyboard.press('Escape');
    await sleep(300);
    return items;
  },
  trackChanges: async () => {
    await cell('SKU-00002', 'supplier').dblclick();
    await page.keyboard.press('Control+a');
    await page.keyboard.type('変更した');
    await page.keyboard.press('Enter');
    await sleep(800);
    return page.evaluate(() => ({ marks: document.querySelectorAll('.ssg-unsaved-mark').length, changes: window.__app.handle().getChanges().rowCount ?? window.__app.handle().getChanges().length }));
  },
  cellNotes: async () => page.evaluate(() => document.querySelectorAll('.ssg-body-cell--has-note').length),
  rangeDecorations: async () => page.evaluate(() => document.querySelectorAll('.ssg-range-decoration').length),
  conditionalFormat: async () => page.evaluate(() => ({ cf: document.querySelectorAll('[class*=ssg-cf], [class*=data-bar], [class*=chip]').length })),
  treeData: async () => page.evaluate(() => document.querySelectorAll('.ssg-tree-toggle').length),
  headerFilters: async () => page.evaluate(() => document.querySelectorAll('.ssg-header-filter-row').length),
  pinnedRows: async () => page.evaluate(() => document.querySelectorAll('[class*=pinned-row]').length),
  newRow: async () => page.evaluate(() => document.querySelectorAll('[data-ssg-new-row]').length),
};

const steps = [];
steps.push({ ...(await snap('start')) });
for (const key of Object.keys(checks)) {
  const t0 = Date.now();
  await setFlag(page, key, true);
  // 機能が届くまで待つ(読み込み中の印が消える)
  await sleep(600);
  await page.waitForFunction(() => window.__app.handle() != null && !document.querySelector('.ssg-root')?.className.includes('loading'), null, { timeout: 20000 }).catch(() => {});
  await sleep(1200);
  const s = await snap(key);
  s.ms = Date.now() - t0;
  try {
    s.check = await checks[key]();
  } catch (e) {
    s.check = `ERR ${String(e).slice(0, 200)}`;
  }
  s.after = await snap(key + ':after-check');
  steps.push(s);
  await page.screenshot({ path: `${SHOTS}/swap-${process.env.TAG ?? 'x'}-${key}.png` });
}
// 元に戻す: 履歴を全部戻して最初の編集(SKU-00005 の在庫数)が戻るか
const undo = await page.evaluate(async () => {
  const h = window.__app.handle();
  let n = 0;
  while (h.canUndo() && n < 20) {
    h.undo();
    n++;
    await new Promise((r) => setTimeout(r, 100));
  }
  return { undone: n, qty5: window.__app.rows()[4].qty, supplier2: window.__app.rows()[1].supplier };
});
steps.push({ label: 'undo-all', ...undo });
writeFileSync(out, JSON.stringify({ steps, console: consoleMsgs, js: jsRequests }, null, 1));
for (const s of steps) console.log(JSON.stringify(s).slice(0, 700));
console.log('console', consoleMsgs.slice(0, 30));
await browser.close();
