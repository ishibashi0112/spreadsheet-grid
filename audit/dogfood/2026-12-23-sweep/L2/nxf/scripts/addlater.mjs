import { createRequire } from 'node:module';
const require = createRequire('/home/user/spreadsheet-grid/package.json');
const { chromium } = require('playwright');
const BASE = process.env.BASE ?? 'http://localhost:4302';
const DELAY = Number(process.env.DELAY ?? 1500);
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1280, height: 1000 } });
const logs = [];
page.on('console', (m) => { if (!/DevTools|HMR/.test(m.text())) { logs.push('[' + m.type() + '] ' + m.text().slice(0, 800)); console.log('   >>> CONSOLE [' + m.type() + '] ' + m.text().slice(0, 300) + ' @' + (m.location()?.url ?? '').slice(-50)); } });
page.on('pageerror', (e) => logs.push('[pageerror] ' + e.message));
const html = await (await fetch(BASE + '/add-later')).text();
const initial = new Set([...html.matchAll(/\/_next\/static\/[^"'\s]+?\.js/g)].map((m) => m[0]));
const delayed = [];
await page.route(/\/_next\/static\/.*\.js(\?|$)/, async (route) => {
  const u = new URL(route.request().url());
  if (!initial.has(u.pathname)) { delayed.push(u.pathname.slice(-40)); await new Promise((r) => setTimeout(r, DELAY)); }
  await route.continue();
});
await page.goto(BASE + '/add-later');
await page.waitForSelector('[data-pane="center"].ssg-body-row');
await page.waitForTimeout(1500);
// 印を付けて、作り直されたかを見る
await page.evaluate(() => { document.querySelector('.ssg-root').__mark = 'orig'; });
const snap = (label) => page.evaluate((label) => {
  const root = document.querySelector('.ssg-root');
  const sc = root?.querySelector('.ssg-scroll-container');
  return {
    label,
    sameRoot: root?.__mark === 'orig',
    rootClass: root?.className,
    ariaBusy: root?.querySelector('[role="grid"]')?.getAttribute('aria-busy'),
    scrollTop: sc ? Math.round(sc.scrollTop) : null,
    selected: [...document.querySelectorAll('[aria-selected="true"]')].map((e) => e.closest('[data-row-key]')?.getAttribute('data-row-key') + ':' + e.getAttribute('aria-colindex')).slice(0, 4),
    editor: !!document.querySelector('.ssg-root input:not(.ssg-bar-input)'),
    total: document.querySelectorAll('.ssg-total-row').length,
    groups: document.querySelectorAll('[data-ssg-col-group]').length,
    pager: (root?.querySelector('.ssg-bar--bottom')?.textContent ?? '').match(/\d+–\d+ \/ \d+ 行/)?.[0] ?? null,
    findBar: document.querySelectorAll('.ssg-find-bar').length,
    unsaved: document.querySelectorAll('.ssg-body-cell--unsaved').length,
    i5name: document.querySelector('[data-pane="center"][data-row-key="I5"] [aria-colindex="3"]')?.textContent ?? null,
    veil: document.querySelectorAll('.ssg-refetch-veil, .ssg-refetch-bar').length,
  };
}, label);
const readState = async () => { await page.click('#read-state'); return page.evaluate(() => (window.__events ?? []).filter((e) => e.msg.startsWith('add-later:state')).slice(-1)[0]?.msg); };
const cell = (key, col) => page.locator(`[data-pane="center"][data-row-key="${key}"] [aria-colindex="${col}"]`);

// 編集して履歴を作る(I3 の品名)
await cell('I3', 3).dblclick();
await page.keyboard.press('Control+a');
await page.keyboard.type('編集した');
await page.keyboard.press('Enter');
await page.waitForTimeout(300);
// スクロールしてセルを選ぶ
await page.evaluate(() => { const sc = document.querySelector('.ssg-scroll-container'); sc.scrollTop = 1500; sc.dispatchEvent(new Event('scroll')); });
await page.waitForTimeout(400);
const target = page.locator('[data-pane="center"].ssg-body-row').nth(5).locator('[aria-colindex="3"]');
await target.click();
await page.keyboard.down('Shift'); await page.keyboard.press('ArrowDown'); await page.keyboard.press('ArrowRight'); await page.keyboard.up('Shift');
await page.waitForTimeout(200);
console.log(JSON.stringify(await snap('before')));
console.log(await readState());

for (const key of ['find', 'totalRow', 'columnGroups', 'trackChanges', 'pagination']) {
  await page.click(`[data-toggle="${key}"]`);
  await page.waitForTimeout(150);
  console.log(JSON.stringify(await snap(`+${key} (loading)`)));
  // 届く前にキーを打つ(編集は止まるはず)
  if (key === 'totalRow') {
    await page.locator('.ssg-shell').first().focus().catch(() => {});
    await page.keyboard.type('X');
    await page.waitForTimeout(100);
    console.log('  typed during load:', JSON.stringify(await snap('typed')));
  }
  await page.waitForTimeout(DELAY + 1200);
  console.log(JSON.stringify(await snap(`+${key} (done)`)));
  console.log('  ', await readState());
}
// 編集後の undo が効くか(履歴が残っているか)
await page.locator('[data-pane="center"].ssg-body-row').first().locator('[aria-colindex="3"]').click();
await page.keyboard.press('Control+z');
await page.waitForTimeout(300);
console.log('after undo', JSON.stringify(await snap('undo')));
// 外す
await page.click('[data-toggle="find"]');
await page.click('[data-toggle="totalRow"]');
await page.waitForTimeout(600);
console.log(JSON.stringify(await snap('-find -totalRow')));
console.log('delayed chunks', delayed.length, delayed.join(' '));
console.log('console:\n  ' + logs.join('\n  '));
await page.screenshot({ path: '/tmp/dogfood-lazy/shot_add-later_final.png' });
await browser.close();
