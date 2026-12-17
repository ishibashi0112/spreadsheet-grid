// print() は呼んだときに印刷の機能を読む
import { open, sleep, waitReady } from './lib.mjs';
const { browser, page, consoleMsgs, jsRequests } = await open(process.argv[2] ?? '?rows=3000');
await waitReady(page);
await sleep(2500);
const before = jsRequests.length;
const res = page.evaluate(async () => {
  const t0 = performance.now();
  try {
    const r = await window.__app.handle().print();
    return { r, ms: Math.round(performance.now() - t0) };
  } catch (e) { return 'ERR ' + e; }
});
const out = await Promise.race([res, sleep(15000).then(() => 'TIMEOUT')]);
console.log('print():', JSON.stringify(out));
console.log('loaded:', jsRequests.slice(before).map((u) => u.replace('/assets/', '')).join(' '));
if (out === 'TIMEOUT') {
  console.log(await page.evaluate(() => [...document.querySelectorAll('[role=dialog],[role=alertdialog],dialog')].map((d) => d.outerHTML.slice(0, 600)).join('\n')));
  await page.screenshot({ path: '/tmp/dogfood-lazy/shots/print-confirm.png' });
}
// 2 回目は読み直さない
const before2 = jsRequests.length;
const out2 = await Promise.race([page.evaluate(() => window.__app.handle().print()), sleep(15000).then(() => 'TIMEOUT')]);
console.log('print() 2:', JSON.stringify(out2), 'loaded:', jsRequests.slice(before2).length);
console.log('console', consoleMsgs);
await browser.close();
