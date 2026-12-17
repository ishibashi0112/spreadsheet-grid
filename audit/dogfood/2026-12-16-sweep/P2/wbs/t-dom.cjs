const { open } = require('./lib-pw.cjs');
(async () => {
  const { browser, page } = await open('http://localhost:3502/');
  await page.locator('.ssg-body-row').first().waitFor();
  const html = await page.evaluate(() => {
    const rows = document.querySelectorAll('.ssg-body-row');
    return [rows[0].outerHTML.slice(0, 2500), rows[rows.length - 1].outerHTML.slice(0, 1500), document.querySelector('.ssg-header-cell')?.outerHTML.slice(0, 1200)].join('\n\n');
  });
  console.log(html);
  await browser.close();
})();
