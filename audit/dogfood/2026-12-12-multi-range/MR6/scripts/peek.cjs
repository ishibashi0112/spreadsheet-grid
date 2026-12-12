const { chromium } = require('playwright');
(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1400, height: 800 } });
  const msgs = [];
  page.on('console', (m) => msgs.push(m.type() + ': ' + m.text()));
  page.on('pageerror', (e) => msgs.push('pageerror: ' + e.message));
  await page.goto(process.argv[2]);
  await page.waitForSelector('[role="gridcell"]');
  await page.waitForTimeout(500);
  const info = await page.evaluate(() => {
    const classes = new Set();
    document.querySelectorAll('.ssg-root *').forEach((e) => e.classList.forEach((c) => { if (c.startsWith('ssg-')) classes.add(c) }));
    const cell = document.querySelector('[data-pane="center"] [role="gridcell"]');
    return { classes: [...classes].sort(), cell: cell?.outerHTML.slice(0, 600), bottom: document.querySelector('.ssg-bottom-bar, [class*="bottom"]')?.className };
  });
  console.log(JSON.stringify(info, null, 1));
  console.log(msgs.join('\n'));
  await browser.close();
})();
