// 最初から多くの機能を使う表(dev の警告)
import { open, sleep, waitReady } from './lib.mjs';
const q = process.argv[2] ?? '?on=find,findReplace,pagination,columnGroups,totalRow,fillHandle,contextMenu,trackChanges,cellNotes,rangeDecorations,conditionalFormat,headerFilters,pinnedRows,newRow,richCopy,printShortcut,advancedFilter';
const t0 = Date.now();
const { browser, page, consoleMsgs, jsRequests } = await open(q);
await waitReady(page, 60000);
console.log('ready', Date.now() - t0, 'ms', 'js', jsRequests.length);
await sleep(3000);
console.log(JSON.stringify(await page.evaluate(() => ({ total: document.querySelectorAll('.ssg-total-row').length, groups: document.querySelectorAll('.ssg-col-group-cell').length, hf: document.querySelectorAll('.ssg-header-filter-row').length, pager: !!document.querySelector('[class*=pager]'), deco: document.querySelectorAll('.ssg-range-decoration').length, note: document.querySelectorAll('.ssg-body-cell--has-note').length }))));
await page.screenshot({ path: '/tmp/dogfood-lazy/shots/allon.png' });
console.log('console', consoleMsgs);
await browser.close();
