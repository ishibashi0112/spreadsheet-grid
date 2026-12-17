// 機能を足してから外す: 素の表に戻るか(全部入りと比べる)
import { writeFileSync } from 'node:fs';
import { open, sleep, waitReady, setFlag } from './lib.mjs';
const { browser, page, consoleMsgs } = await open('?rows=500');
await waitReady(page);
await sleep(1500);
const sig = () => page.evaluate(() => {
  const root = document.querySelector('.ssg-root');
  const classes = [...new Set([...root.querySelectorAll('*')].flatMap((e) => [...e.classList]))].filter((c) => c.startsWith('ssg')).sort();
  return { rows: root.querySelectorAll('.ssg-body-row[data-row-key]').length, headerRows: root.querySelectorAll('.ssg-header-row').length, classes, counts: window.__app.handle().getRowCounts(), page: window.__app.handle().getPageInfo() };
});
const keys = ['find', 'pagination', 'totalRow', 'columnGroups', 'headerFilters', 'rangeDecorations', 'cellNotes', 'conditionalFormat', 'treeData', 'fillHandle', 'pinnedRows'];
const s0 = await sig();
for (const k of keys) await setFlag(page, k, true);
await sleep(4000);
const s1 = await sig();
for (const k of keys) await setFlag(page, k, false);
await sleep(2000);
const s2 = await sig();
const added = s1.classes.filter((c) => !s0.classes.includes(c));
const left = s2.classes.filter((c) => !s0.classes.includes(c));
const gone = s0.classes.filter((c) => !s2.classes.includes(c));
const res = { s0: { ...s0, classes: s0.classes.length }, s1: { ...s1, classes: added }, s2: { ...s2, classes: { left, gone } }, console: consoleMsgs };
writeFileSync(process.argv[2], JSON.stringify(res, null, 1));
console.log(JSON.stringify(res));
await browser.close();
