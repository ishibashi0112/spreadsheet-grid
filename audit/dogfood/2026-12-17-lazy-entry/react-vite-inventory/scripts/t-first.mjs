// 最初の描画: 骨組みが出るか・ref が null の間・最初に読む JS
import { open, sleep } from './lib.mjs';
const { browser, page, consoleMsgs, jsRequests } = await open(process.argv[2] ?? '');
const t0 = Date.now();
const samples = [];
for (let i = 0; i < 30; i++) {
  samples.push(await page.evaluate(() => (window.__app?.handle() ? 'R' : document.querySelector('.ssg-root--loading') ? 'S' : '-')));
  await sleep(50);
}
await sleep(2000);
console.log(process.argv[2] ?? '(なし)', 'samples', samples.join(''), 'js:', jsRequests.filter((u) => u.startsWith('/assets/')).map((u) => u.slice(8)).join(' '));
await browser.close();
