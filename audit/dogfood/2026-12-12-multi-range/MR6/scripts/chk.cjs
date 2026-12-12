const { chromium } = require('playwright');
(async () => {
  const b = await chromium.launch();
  for (const u of ['http://127.0.0.1:5786/', 'http://127.0.0.1:5796/']) {
    const p = await b.newPage();
    await p.goto(u); await p.waitForSelector('[role=gridcell]');
    console.log(u, await p.evaluate(() => typeof window.__grid.getSelectionRanges));
    await p.close();
  }
  await b.close();
})();
