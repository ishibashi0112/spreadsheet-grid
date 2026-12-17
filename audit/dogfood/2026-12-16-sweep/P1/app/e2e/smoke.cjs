const { open, shot } = require('./lib.cjs');
(async () => {
  const { browser, page, consoleMsgs } = await open();
  await shot(page, '01-initial');
  const html = await page.evaluate(() => {
    const r = document.querySelector('.ssg-root');
    return { cls: r.className, rows: document.querySelectorAll('.ssg-body-row').length, attrs: [...document.querySelectorAll('.ssg-body-row')].slice(0, 2).map(e => e.outerHTML.slice(0, 400)) };
  });
  console.log(JSON.stringify(html, null, 1));
  console.log(consoleMsgs.join('\n'));
  await browser.close();
})();
