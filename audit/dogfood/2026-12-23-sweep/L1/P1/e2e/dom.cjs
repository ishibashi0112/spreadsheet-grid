const { open } = require('./lib.cjs');
(async () => {
  const { browser, page } = await open();
  const out = await page.evaluate(() => {
    const pager = document.querySelector('[class*="pager"]');
    const hf = document.querySelector('.ssg-header-filter-row');
    return {
      pager: pager ? pager.outerHTML.slice(0, 1500) : null,
      hf: hf ? [...hf.querySelectorAll('.ssg-header-filter-cell')].slice(0, 4).map((c) => c.outerHTML.slice(0, 500)) : null,
      bottom: document.querySelector('.ssg-bottom-bar, [class*="bottom-bar"]')?.className,
    };
  });
  console.log(JSON.stringify(out, null, 1));
  await browser.close();
})();
