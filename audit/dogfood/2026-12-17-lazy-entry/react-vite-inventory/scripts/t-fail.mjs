// 機能のファイルの読み込みに失敗したとき
import { sleep, waitReady, setFlag } from './lib.mjs';
import { createRequire } from 'node:module';
const require = createRequire('/home/user/spreadsheet-grid/package.json');
const { chromium } = require('playwright');
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1400, height: 900 } });
const consoleMsgs = [];
page.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') consoleMsgs.push(`[${m.type()}] ${m.text().slice(0, 200)}`); });
page.on('pageerror', (e) => consoleMsgs.push(`[pageerror] ${e}`));
let fails = Number(process.env.FAILS ?? 1);
let hits = 0;
await page.route(/\/assets\/totalRow-[^/]+\.js$/, async (route) => { hits++; if (fails-- > 0) await route.abort(); else await route.continue(); });
await page.goto('http://127.0.0.1:4301/' + (process.argv[2] ?? ''));
await waitReady(page, 30000).catch(() => console.log('ready にならない'));
await sleep(1000);
const st = () => page.evaluate(() => ({ handle: !!window.__app.handle(), total: document.querySelectorAll('.ssg-total-row').length, loading: document.querySelector('.ssg-root')?.className.includes('loading'), rows: document.querySelectorAll('.ssg-body-row[data-row-key]').length }));
if (!process.argv[2]) { await setFlag(page, 'totalRow', true); await sleep(2500); }
console.log('失敗した後:', JSON.stringify(await st()), 'hits', hits);
// 同じ表で外して付け直す
await setFlag(page, 'totalRow', false); await sleep(800); await setFlag(page, 'totalRow', true); await sleep(2500);
console.log('prop を外して付け直す:', JSON.stringify(await st()), 'hits', hits);
// 別の機能を足す(読み直すきっかけになるか)
await setFlag(page, 'pagination', true); await sleep(2500);
console.log('別の機能を足す:', JSON.stringify(await st()), 'hits', hits);
// 表を付け直す
await page.evaluate(() => window.__app.setMounted(false)); await sleep(500); await page.evaluate(() => window.__app.setMounted(true)); await sleep(3000);
console.log('表を付け直す:', JSON.stringify(await st()), 'hits', hits);
// preloadGridFeatures で読み直す
console.log('console', consoleMsgs);
await browser.close();
