const { chromium } = require('playwright');
(async () => {
  const b = await chromium.launch();
  const p = await b.newPage({ viewport: { width: 1280, height: 800 } });
  await p.goto(process.argv[2]);
  await p.waitForSelector('.ssg-body-cell');
  await p.waitForTimeout(400);
  await p.locator(`.ssg-body-row[data-row-index="0"] .ssg-body-cell[data-ssg-col-key="${process.argv[3]}"]`).click();
  await p.keyboard.press('Alt+ArrowDown');
  await p.waitForTimeout(300);
  console.log(await p.evaluate(() => [...document.querySelectorAll('.ssg-menu-panel .ssg-menu-item')].map((e) => e.textContent)));
  await p.locator('.ssg-menu-panel .ssg-menu-item', { hasText: process.argv[4] }).first().click();
  await p.waitForTimeout(600);
  console.log(await p.evaluate(() => ({ pop: !!document.querySelector('.ssg-filter-popover'), cls: [...new Set([...document.querySelectorAll('.ssg-filter-popover *')].map((e) => e.className).filter((c) => typeof c === 'string' && c.includes('dp')))].slice(0, 20), text: document.querySelector('.ssg-filter-popover')?.textContent?.slice(0, 300) })));
  await p.screenshot({ path: '/tmp/df-slots/shots/probe-filter.png' });
  await b.close();
})();