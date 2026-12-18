// 「Cannot update a component while rendering」がどの操作で出るか
import { open, sleep, waitReady, setFlag } from './lib.mjs';
const keys = (process.argv[2] ?? 'find,pagination,columnGroups,totalRow,fillHandle,rowDrag,contextMenu,trackChanges,cellNotes,rangeDecorations,conditionalFormat,treeData,headerFilters,pinnedRows,newRow').split(',');
const { browser, page } = await open(process.argv[3] ?? '');
const msgs = [];
page.on('console', async (m) => {
  if (m.type() !== 'error') return;
  const args = await Promise.all(m.args().map((a) => a.jsonValue().catch(() => '?')));
  msgs.push({ when: current, text: args.map((a) => String(a).slice(0, 1500)).join(' | ') });
});
let current = 'load';
await waitReady(page);
await sleep(1500);
for (const k of keys) {
  current = k;
  await setFlag(page, k, true);
  await sleep(2500);
}
current = 'end';
await sleep(500);
for (const m of msgs) console.log(m.when, '::', m.text.slice(0, 2500));
console.log('count', msgs.length);
await browser.close();
