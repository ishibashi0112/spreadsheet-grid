import { open, sleep, waitReady } from './lib.mjs';
const { browser, page, consoleMsgs } = await open(process.argv[2] ?? '?on=contextMenu');
await waitReady(page);
await sleep(1500);
const cell = page.locator('.ssg-body-row[data-row-key="SKU-00003"] .ssg-body-cell[data-ssg-col-key="name"]').first();
await cell.click({ button: 'right' });
await sleep(1500);
console.log(await page.evaluate(() => {
  const m = document.querySelector('[role=menu]');
  return m ? [m.className, [...m.querySelectorAll('[role^=menuitem]')].map((e) => e.getAttribute('role') + ':' + e.textContent.trim()).join(' / ')].join('\n') : 'no menu';
}));
await page.screenshot({ path: '/tmp/dogfood-lazy/shots/menu.png' });
console.log(consoleMsgs);
await browser.close();
