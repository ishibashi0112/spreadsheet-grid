const { chromium } = require('playwright');
(async () => {
  const b = await chromium.launch();
  for (const port of [5506, 5516]) {
    const p = await b.newPage({ viewport: { width: 1400, height: 900 } });
    await p.goto(`http://localhost:${port}/?run=0&rows=200`);
    await p.waitForSelector('.ssg-body-cell'); await p.waitForTimeout(500);
    const info = await p.evaluate(() => {
      const rows = window.__app.getRows().slice(0, 12).map(r => [r.symbol, r.last, r.target, r.memo, r.sector]);
      const btns = [...document.querySelectorAll('[role=columnheader] button, [role=columnheader] [aria-label]')].slice(0, 6).map(e => e.getAttribute('aria-label') + '|' + e.className);
      return { rows, btns };
    });
    console.log(port, JSON.stringify(info));
    await p.close();
  }
  await b.close();
})();
