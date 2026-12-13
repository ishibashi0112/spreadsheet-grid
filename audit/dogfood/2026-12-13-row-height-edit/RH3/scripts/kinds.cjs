const { open } = require('./lib.cjs');
(async () => {
  const { browser, page } = await open(process.argv[2], { reducedMotion: 'reduce' });
  if (process.argv[3]) await page.evaluate((f) => { const sc = document.querySelector('.ssg-scroll-container'); sc.scrollTop = Number(f) * (sc.scrollHeight - sc.clientHeight); }, process.argv[3]);
  await page.waitForTimeout(400);
  const info = await page.evaluate(() => [...document.querySelectorAll('.ssg-body-row[data-pane="center"]')].slice(0, 14).map((el) => `${el.getAttribute('data-row-index')} key=${el.getAttribute('data-row-key')} h=${el.getBoundingClientRect().height} cls=${el.className.replace('ssg-body-row', '').trim()} ${el.textContent.slice(0, 24)}`));
  console.log(info.join('\n'));
  await page.screenshot({ path: `/tmp/dogfood-rh/RH3/shots/kinds-${process.argv[2].replace(/[=&]/g, '_')}.png` });
  await browser.close();
})();
