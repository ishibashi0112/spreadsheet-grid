import { createRequire } from 'node:module';
const require = createRequire('/home/user/spreadsheet-grid/package.json');
const { chromium } = require('playwright');
const BASE = process.env.BASE ?? 'http://localhost:4302';
const browser = await chromium.launch();
const mk = async (path, { delay = 0, abort = false } = {}) => {
  const page = await browser.newPage({ viewport: { width: 1280, height: 1000 } });
  const logs = [];
  page.on('console', (m) => { if (!/DevTools|HMR/.test(m.text())) logs.push('[' + m.type() + '] ' + m.text().slice(0, 300)); });
  page.on('pageerror', (e) => logs.push('[pageerror] ' + e.message));
  if (delay || abort) {
    const html = await (await fetch(BASE + path)).text();
    const initial = new Set([...html.matchAll(/\/_next\/static\/[^"'\s]+?\.js/g)].map((m) => m[0]));
    await page.route(/\/_next\/static\/.*\.js(\?|$)/, async (route) => {
      const u = new URL(route.request().url());
      if (!initial.has(u.pathname) && !/hmr-client/.test(u.pathname)) {
        if (abort) return route.abort();
        await new Promise((r) => setTimeout(r, delay));
      }
      await route.continue();
    });
  }
  return { page, logs };
};

// 1) 後から足した find で Ctrl+F が効くか
{
  const { page, logs } = await mk('/add-later');
  await page.goto(BASE + '/add-later');
  await page.waitForSelector('[data-pane="center"].ssg-body-row');
  await page.waitForTimeout(1000);
  await page.click('[data-toggle="find"]');
  await page.waitForTimeout(1500);
  await page.locator('[data-pane="center"][data-row-key="I2"] [aria-colindex="3"]').click();
  await page.keyboard.press('Control+f');
  await page.waitForTimeout(400);
  const bar = await page.locator('.ssg-find-bar').count();
  if (bar) { await page.keyboard.type('品目 12'); await page.waitForTimeout(800); }
  const marks = await page.locator('mark.ssg-find-mark').count();
  console.log('1) find bar', bar, 'marks', marks, 'focus in bar', await page.evaluate(() => !!document.activeElement?.closest('.ssg-find-bar')));
  console.log('   logs', logs.join(' / ').slice(0, 300));
  await page.close();
}
// 2) 骨組みの間にグローバルフィルターへ打つ
{
  const { page, logs } = await mk('/features', { delay: 3000 });
  await page.goto(BASE + '/features');
  await page.waitForTimeout(1500); // ハイドレーション後・機能が届く前
  const input = page.locator('.ssg-bar-input').first();
  const info = await input.evaluate((e) => ({ disabled: e.disabled, readOnly: e.readOnly, inert: !!e.closest('[inert]'), tabIndex: e.tabIndex }));
  let typed = 'n/a';
  try { await input.click({ timeout: 1500 }); await page.keyboard.type('部門'); typed = await input.inputValue(); } catch (e) { typed = 'click failed: ' + e.message.split('\n')[0]; }
  console.log('2) skeleton filter input', JSON.stringify(info), 'typed->', typed, 'activeEl', await page.evaluate(() => document.activeElement?.tagName + '.' + document.activeElement?.className));
  // Tab で入れるか
  await page.locator('h1').click();
  await page.keyboard.press('Tab'); await page.keyboard.press('Tab'); await page.keyboard.press('Tab'); await page.keyboard.press('Tab'); await page.keyboard.press('Tab');
  console.log('   after Tab x5 active:', await page.evaluate(() => { const a = document.activeElement; return a?.tagName + '.' + a?.className + ' inGrid=' + !!a?.closest('.ssg-root'); }));
  await page.waitForTimeout(3500);
  console.log('   after load filter value:', await page.locator('.ssg-bar-input').first().inputValue(), 'rows', await page.locator('[data-pane="center"].ssg-body-row').count());
  console.log('   logs', logs.join(' / ').slice(0, 300));
  await page.close();
}
// 3) 機能の読み込みに失敗する
{
  const { page, logs } = await mk('/features', { abort: true });
  await page.goto(BASE + '/features');
  await page.waitForTimeout(4000);
  const s = await page.evaluate(() => ({
    loading: document.querySelectorAll('.ssg-root--loading').length,
    rows: document.querySelectorAll('[data-pane="center"].ssg-body-row:not(.ssg-body-row--placeholder)').length,
    pager: document.querySelectorAll('.ssg-bar--paged').length,
    tree: document.querySelectorAll('.ssg-tree-toggle').length,
    total: document.querySelectorAll('.ssg-total-row').length,
    groups: document.querySelectorAll('[data-ssg-col-group]').length,
    handle: document.querySelector('[data-testid="handle-arrived"]')?.textContent,
  }));
  console.log('3) abort', JSON.stringify(s));
  console.log('   logs\n     ' + logs.join('\n     ').slice(0, 2000));
  await page.close();
}
await browser.close();
