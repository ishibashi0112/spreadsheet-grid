const { open } = require('./lib.cjs');
(async () => {
  const { browser, page } = await open();
  console.log(await page.evaluate(() => { const c = document.querySelectorAll('.ssg-body-cell'); return [...c].slice(0, 4).map((e) => e.outerHTML.slice(0, 300)).join('\n'); }));
  await browser.close();
})();
