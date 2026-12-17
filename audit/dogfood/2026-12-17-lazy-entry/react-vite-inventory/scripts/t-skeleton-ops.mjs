// 骨組みの間の操作(全体の検索の欄・見出しの並べ替え・列幅)がどうなるか
import { sleep, waitReady } from './lib.mjs';
import { createRequire } from 'node:module';
const require = createRequire('/home/user/spreadsheet-grid/package.json');
const { chromium } = require('playwright');
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1400, height: 900 } });
const consoleMsgs = [];
page.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') consoleMsgs.push(`[${m.type()}] ${m.text().slice(0, 300)}`); });
await page.route(/\/assets\/(dateTimeEditors)-[^/]+\.js$/, async (route) => { await sleep(5000); await route.continue(); });
await page.goto('http://127.0.0.1:4301/' + (process.argv[2] ?? ''));
await sleep(1000);
const input = page.locator('.ssg-bar-input').first();
const info = await page.evaluate(() => {
  const i = document.querySelector('.ssg-bar-input');
  const btns = [...document.querySelectorAll('.ssg-root button')].map((b) => `${b.getAttribute('aria-label') ?? b.textContent.trim()}${b.disabled ? '(disabled)' : ''}`);
  return { inputDisabled: i?.disabled, inputReadOnly: i?.readOnly, buttons: btns.slice(0, 20) };
});
console.log('骨組みの部品:', JSON.stringify(info));
await input.click();
await input.type('工具', { delay: 50 });
console.log('欄の値(骨組みの間):', await input.inputValue());
// 見出しを押す(並べ替え)
await page.locator('.ssg-header-cell').filter({ hasText: '品名' }).first().click();
await sleep(200);
// 列メニュー
const menuBtn = page.locator('.ssg-header-cell').filter({ hasText: '品名' }).first().locator('button').first();
if (await menuBtn.count()) { await menuBtn.click().catch((e) => console.log('menu click err', String(e).slice(0, 100))); await sleep(500); console.log('列メニュー(骨組み):', await page.evaluate(() => document.querySelector('[role=menu]')?.textContent?.slice(0, 80) ?? 'なし')); await page.keyboard.press('Escape'); }
await waitReady(page, 20000);
await sleep(1000);
console.log('表ができた後:', JSON.stringify(await page.evaluate(() => ({ input: document.querySelector('.ssg-bar-input')?.value, state: window.__app.handle().getState(), shown: window.__app.handle().getRowCounts(), focus: document.activeElement?.className }))).slice(0, 600));
console.log('console', consoleMsgs);
await browser.close();
