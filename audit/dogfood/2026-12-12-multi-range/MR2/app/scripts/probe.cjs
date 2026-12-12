const L = require('./lib.cjs');
(async () => {
  const { browser, page, logs } = await L.open({});
  await L.waitForGrid(page);
  const info = await page.evaluate(() => {
    const row = document.querySelector('[role="row"][aria-rowindex="2"]');
    const header = document.querySelector('[role="columnheader"]');
    const bar = [...document.querySelectorAll('[class*="bar"]')].map((e) => e.className).slice(0, 10);
    return {
      rowHtml: row?.outerHTML.slice(0, 1500),
      header: header?.outerHTML.slice(0, 600),
      bar,
      rows: document.querySelectorAll('[role="row"]').length,
    };
  });
  console.log(JSON.stringify(info, null, 1));
  await page.screenshot({ path: '/tmp/dogfood-mr/MR2/shots/probe.png' });
  console.log(logs.join('\n'));
  await browser.close();
})();
