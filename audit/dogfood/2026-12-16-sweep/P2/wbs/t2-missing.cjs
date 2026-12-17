const { open } = require('./lib-pw.cjs');
(async () => {
  const base = process.argv[2] ?? 'http://localhost:3502';
  const { browser, page, logs } = await open(base + '/missing');
  await page.locator('.ssg-body-row').first().waitFor({ timeout: 60000 });
  await page.waitForTimeout(1500);
  // エディタを開いて、date / select の挙動も見る
  await page.screenshot({ path: 'shots/02-missing.png' });
  console.log(logs.filter((l) => !l.includes('React DevTools') && !l.includes('[HMR]')).join('\n---\n'));
  await browser.close();
})();
