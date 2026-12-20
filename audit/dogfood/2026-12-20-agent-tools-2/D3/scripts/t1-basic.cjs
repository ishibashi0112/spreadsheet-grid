const { open, j } = require('./lib.cjs');
(async () => {
  const { browser, page, logs, exec } = await open('/');
  const defs = await page.evaluate(() => window.agentTools.definitions.map((d) => d.name));
  console.log('tools', defs);
  const gv = await exec('sales_get_view', {});
  console.log(j(gv));
  await page.screenshot({ path: 'shot-initial.png' });
  console.log('LOGS', logs.filter((l) => !l.includes('[HMR]') && !l.includes('React DevTools')).join('\n'));
  await browser.close();
})();