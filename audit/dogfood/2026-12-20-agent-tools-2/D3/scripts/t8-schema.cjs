const { open, j } = require('./lib.cjs');
(async () => {
  const { browser, page, exec } = await open('/');
  const defs = await page.evaluate(() => window.agentTools.definitions);
  for (const d of defs) console.log('#', d.name, '\n', d.description, '\n', JSON.stringify(d.inputSchema));
  const ann = await page.evaluate(() => window.agentTools.tools.map((t) => [t.name, t.annotations]));
  console.log(JSON.stringify(ann));
  await browser.close();
})();