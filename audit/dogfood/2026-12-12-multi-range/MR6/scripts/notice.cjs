const { chromium } = require('playwright');
const BASE = process.argv[2];
(async () => {
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 1400, height: 900 }, reducedMotion: 'reduce' });
  await ctx.grantPermissions(['clipboard-read', 'clipboard-write'], { origin: new URL(BASE).origin });
  const page = await ctx.newPage();
  await page.goto(BASE + '/?mode=multi'); await page.waitForSelector('[role=gridcell]'); await page.waitForTimeout(500);
  const pt = (r, k) => page.evaluate(({ r, k }) => { const b = document.querySelector(`.ssg-body-row[data-row-index="${r}"] [data-ssg-col-key="${k}"]`).getBoundingClientRect(); return { x: b.left + b.width / 2, y: b.top + b.height / 2 }; }, { r, k });
  const notice = () => page.evaluate(() => {
    const els = [...document.querySelectorAll('body *')].filter((e) => e.children.length === 0 && /複数の範囲/.test(e.textContent || ''));
    return els.map((e) => { const r = e.getBoundingClientRect(); const cs = getComputedStyle(e); return { cls: e.className, vis: r.width > 0 && cs.visibility !== 'hidden' && cs.opacity !== '0', y: Math.round(r.top), x: Math.round(r.left), role: e.closest('[role]')?.getAttribute('role'), live: e.closest('[aria-live]')?.getAttribute('aria-live') }; });
  });
  const setup = async () => {
    const a = await pt(1, 'qty'); await page.mouse.click(a.x, a.y);
    const b = await pt(3, 'price'); await page.keyboard.down('Control'); await page.mouse.click(b.x, b.y); await page.keyboard.up('Control');
    await page.keyboard.press('Control+c');
  };
  await setup();
  const t0 = Date.now();
  for (let i = 0; i < 12; i++) { const n = await notice(); console.log('t+' + (Date.now() - t0), JSON.stringify(n)); await page.waitForTimeout(800); }
  // キーで動かしたら消えるか
  await setup(); await page.waitForTimeout(200);
  console.log('after copy', JSON.stringify(await notice()));
  await page.keyboard.press('ArrowDown'); await page.waitForTimeout(200);
  console.log('after ArrowDown', JSON.stringify(await notice()));
  await setup(); await page.waitForTimeout(200);
  const c = await pt(10, 'item'); await page.mouse.click(c.x, c.y); await page.waitForTimeout(200);
  console.log('after click elsewhere', JSON.stringify(await notice()));
  await setup(); await page.waitForTimeout(200);
  await page.mouse.wheel(0, 600); await page.waitForTimeout(400);
  console.log('after wheel', JSON.stringify(await notice()));
  await page.screenshot({ path: '../out/notice-after-wheel.png' });
  await browser.close();
})();
