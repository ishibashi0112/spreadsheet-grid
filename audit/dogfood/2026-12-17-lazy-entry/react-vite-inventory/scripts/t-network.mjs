// 機能を足したときに、その機能の JS だけが届くか(本番のビルド)
import { open, sleep, waitReady, setFlag } from './lib.mjs';
const { browser, page, consoleMsgs, jsRequests } = await open(process.argv[2] ?? '');
await waitReady(page);
await sleep(3000);
let seen = 0;
const take = () => { const r = jsRequests.slice(seen).map((u) => u.replace(/^\/assets\//, '')); seen = jsRequests.length; return r; };
console.log('initial:', take().join(' '));
const steps = (process.argv[3] ?? 'find,pagination,totalRow,columnGroups,fillHandle,rowDrag,contextMenu,trackChanges,cellNotes,rangeDecorations,conditionalFormat,treeData,headerFilters,findReplace,newRow,richCopy,rowEdit,pinnedRows,advancedFilter').split(',');
for (const k of steps) {
  await setFlag(page, k, true);
  await sleep(2000);
  console.log(`${k}:`, take().join(' '));
}
// 同じ機能を外して付け直す
await setFlag(page, 'find', false); await sleep(800); await setFlag(page, 'find', true); await sleep(1500);
console.log('find again:', take().join(' '));
// print は呼んだときに読む
await page.evaluate(() => { window.print = () => { window.__printed = (window.__printed ?? 0) + 1; }; });
const r = await page.evaluate(async () => { try { return await window.__app.handle().print(); } catch (e) { return 'ERR ' + e; } });
await sleep(1500);
console.log('print():', JSON.stringify(r), take().join(' '), 'window.print called:', await page.evaluate(() => window.__printed ?? 0));
console.log('console', consoleMsgs);
await browser.close();
