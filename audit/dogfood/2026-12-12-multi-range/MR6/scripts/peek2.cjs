const { chromium } = require('playwright');
(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1400, height: 800 } });
  await page.goto(process.argv[2]);
  await page.waitForSelector('[role="gridcell"]');
  await page.waitForTimeout(500);
  const info = await page.evaluate(() => {
    const row = document.querySelector('[data-pane="center"].ssg-body-row');
    const rh = document.querySelector('.ssg-row-header-cell');
    const hc = document.querySelector('.ssg-header-cell');
    const bb = document.querySelector('.ssg-bar--bottom');
    return { row: row?.outerHTML.slice(0, 400), rowAttrs: [...row.attributes].map(a=>a.name+'='+a.value), rh: rh?.outerHTML.slice(0,400), hc: hc?.outerHTML.slice(0,500), bb: bb?.innerText, grid: document.querySelector('[role=grid]')?.outerHTML.slice(0,300) };
  });
  console.log(JSON.stringify(info, null, 1));
  await browser.close();
})();
