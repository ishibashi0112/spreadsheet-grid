import { open, sleep } from './lib.mjs';
const { browser, page } = await open('');
await sleep(3000);
console.log(await page.evaluate(() => {
  const row = document.querySelector('.ssg-body-row');
  const cell = document.querySelectorAll('.ssg-body-cell')[3];
  const sc = document.querySelector('.ssg-scroll-container');
  return [row.outerHTML.slice(0, 400), cell.outerHTML.slice(0, 400), sc.className, sc.scrollHeight, JSON.stringify(window.__app.handle().getState()).slice(0, 600)].join('\n----\n');
}));
await browser.close();
