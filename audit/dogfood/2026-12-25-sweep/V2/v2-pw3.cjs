const { chromium } = require('playwright');
(async () => {
  const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: 900, height: 600 } });
  await p.goto('http://127.0.0.1:5320/?m=fill'); await p.waitForSelector('.ssg-body-cell'); await p.waitForTimeout(800);
  const cell = (r, i) => p.locator(`.ssg-body-row[data-pane=center][data-row-index="${r}"] .ssg-body-cell`).nth(i);
  await cell(0, 1).click(); await cell(2, 1).click({ modifiers: ['Shift'] }); await p.waitForTimeout(300); const h = await p.locator('.ssg-fill-handle').first().boundingBox(); const z = await cell(8, 1).boundingBox(); console.log(h, z, await p.locator('.ssg-fill-handle').count());
  await p.mouse.move(h.x + 2, h.y + 2); await p.mouse.down(); await p.mouse.move(z.x + 40, z.y - 40, { steps: 6 }); await p.mouse.move(z.x + 40, z.y + 18, { steps: 6 }); await p.waitForTimeout(200); await p.screenshot({ path: '/tmp/audit28/v2-t.png' }); await p.mouse.up(); await p.waitForTimeout(400); console.log(await p.evaluate(() => window.rows.map((r) => r.t).join(',')));
  for (const k of ['constructor2', 'constructor']) { await p.goto('http://127.0.0.1:5320/?m=ctor&hf=1&k=' + k); await p.waitForSelector('.ssg-body-cell'); await p.waitForTimeout(500); console.log(k, await p.evaluate(() => [...document.querySelectorAll('.ssg-header-filter-row')].map((x) => x.innerHTML.slice(0, 700)))); await p.screenshot({ path: '/tmp/audit28/v2-hf-' + k + '.png' }); }
  await b.close();
})();