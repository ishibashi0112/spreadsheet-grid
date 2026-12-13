const { chromium } = require('/opt/node-tools/node_modules/playwright');
(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1000, height: 800 } });
  await page.goto('http://127.0.0.1:5803/?min=1&n=1000000');
  await page.waitForSelector('.ssg-body-row[data-row-index]');
  await page.click('[data-testid=jump]'); await page.waitForTimeout(300);
  const box = await page.evaluate(() => { const r = [...document.querySelectorAll('.ssg-body-row[data-pane=center] [data-ssg-col-key=text]')][5].getBoundingClientRect(); return { x: r.left + 20, y: r.top + r.height / 2 }; });
  await page.mouse.click(box.x, box.y); await page.waitForTimeout(200);
  console.log(await page.evaluate(() => ({ ad: document.querySelector('.ssg-shell')?.getAttribute('aria-activedescendant'), ids: [...document.querySelectorAll('[id*=active]')].map((e) => e.id + ' ' + e.className.slice(0, 40)), ae: document.activeElement.className.slice(0, 40), shells: document.querySelectorAll('.ssg-shell').length })));
  await browser.close();
})();
