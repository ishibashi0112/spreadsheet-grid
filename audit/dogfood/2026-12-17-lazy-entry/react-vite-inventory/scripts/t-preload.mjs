// ボタンに乗ったら preloadGridFeatures、押したら機能を足す。外して付け直す
import { open, sleep, waitReady, markRoot } from './lib.mjs';
const { browser, page, consoleMsgs, jsRequests } = await open('');
await waitReady(page);
await sleep(2500);
let seen = jsRequests.length;
const take = () => { const r = jsRequests.slice(seen).map((u) => u.replace(/^\/assets\//, '')); seen = jsRequests.length; return r.join(' '); };
const btn = page.getByTestId('preload');
await btn.hover();
await sleep(1500);
console.log('hover で読んだ:', take(), '| log:', await page.evaluate(() => window.__app.log.filter((l) => l.startsWith('preload'))));
await markRoot(page, 'p1');
// 押した直後に骨組み/読み込み中の印が出るか(先読み済みなら出ないはず)
const watch = page.evaluate(() => new Promise((resolve) => {
  const root = document.querySelector('.ssg-root');
  let sawLoading = false;
  const mo = new MutationObserver(() => { if (document.querySelector('.ssg-root')?.className.includes('loading')) sawLoading = true; });
  mo.observe(document.body, { subtree: true, attributes: true, attributeFilter: ['class'], childList: true });
  setTimeout(() => { mo.disconnect(); resolve({ sawLoading, sameRoot: document.querySelector('.ssg-root') === root }); }, 1500);
}));
await btn.click();
console.log('押した後:', JSON.stringify(await watch), '読んだ:', take());
console.log('ページ情報:', JSON.stringify(await page.evaluate(() => window.__app.handle().getPageInfo())), '合計行:', await page.evaluate(() => document.querySelectorAll('.ssg-total-row').length));
// 外して付け直す
await page.getByRole('button', { name: '表を外す' }).click();
await sleep(800);
console.log('外した後 handle:', await page.evaluate(() => window.__app.handle()));
const watch2 = page.evaluate(() => new Promise((resolve) => {
  let sawSkeleton = false;
  const mo = new MutationObserver(() => { const r = document.querySelector('.ssg-root'); if (r && r.className.includes('loading')) sawSkeleton = true; });
  mo.observe(document.body, { subtree: true, attributes: true, childList: true });
  setTimeout(() => { mo.disconnect(); resolve({ sawSkeleton }); }, 1500);
}));
await page.getByRole('button', { name: '表を付け直す' }).click();
console.log('付け直した:', JSON.stringify(await watch2), '読んだ:', take(), 'handle', await page.evaluate(() => !!window.__app.handle()));
console.log('ページ情報:', JSON.stringify(await page.evaluate(() => window.__app.handle().getPageInfo())), '合計行:', await page.evaluate(() => document.querySelectorAll('.ssg-total-row').length), 'findbar(openFind)', await page.evaluate(async () => { window.__app.handle().openFind({ query: '工具' }); await new Promise((r) => setTimeout(r, 800)); return !!document.querySelector('.ssg-find-bar'); }));
console.log('console', consoleMsgs);
await browser.close();
