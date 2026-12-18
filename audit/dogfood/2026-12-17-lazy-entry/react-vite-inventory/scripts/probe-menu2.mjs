import { open, sleep, waitReady, setFlag } from './lib.mjs';
const flags = (process.argv[2] ?? 'contextMenu').split(',');
const { browser, page, consoleMsgs } = await open('');
await waitReady(page);
await sleep(1500);
for (const f of flags) { await setFlag(page, f, true); await sleep(2500); }
const cell = page.locator('.ssg-body-row[data-row-key="SKU-00003"] .ssg-body-cell[data-ssg-col-key="name"]').first();
await cell.click({ button: 'right' });
await sleep(1500);
console.log(await page.evaluate(() => {
  const m = document.querySelector('[role=menu]');
  return m ? [...m.querySelectorAll('[role^=menuitem]')].map((e) => e.textContent.trim()).join(' / ') : 'no menu';
}));
await page.screenshot({ path: '/tmp/dogfood-lazy/shots/menu2.png' });
console.log(consoleMsgs);
await browser.close();
