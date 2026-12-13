const { open } = require('./lib.cjs');
(async () => {
  const { browser, page, consoleMsgs } = await open('/', { mobile: true, dsf: 2 });
  console.log('coarse', await page.evaluate(() => matchMedia('(pointer: coarse)').matches));
  const cell = page.locator('.ssg-body-row[data-row-key="2"] [data-ssg-col-key="date"]').first();
  const b = await cell.boundingBox();
  await page.touchscreen.tap(b.x + 20, b.y + 10);
  await page.waitForTimeout(60);
  await page.touchscreen.tap(b.x + 20, b.y + 10);
  await page.waitForTimeout(400);
  const sizes = await page.evaluate(() => {
    const out = {};
    const pick = (sel) => { const el = document.querySelector(sel); if (!el) return null; const r = el.getBoundingClientRect(); return `${Math.round(r.width)}x${Math.round(r.height)}`; };
    out.save = pick('[data-ssg-row-edit-button=save]');
    out.cancel = pick('[data-ssg-row-edit-button=cancel]');
    out.strip = pick('.ssg-row-edit-strip');
    out.barInput = pick('.ssg-bar-input');
    out.barButtons = [...document.querySelectorAll('.ssg-bar button, .ssg-bar-chip')].slice(0, 6).map((e) => `${e.className.split(' ')[0]} ${Math.round(e.getBoundingClientRect().width)}x${Math.round(e.getBoundingClientRect().height)}`);
    out.headerMenu = [...document.querySelectorAll('.ssg-header-cell button')].slice(0, 3).map((e) => `${e.className.split(' ')[0]} ${Math.round(e.getBoundingClientRect().width)}x${Math.round(e.getBoundingClientRect().height)}`);
    return out;
  });
  console.log(JSON.stringify(sizes, null, 1));
  const strip = await page.locator('.ssg-row-edit-strip').boundingBox();
  await page.screenshot({ path: 'e2e/shots/25-touch-strip.png', clip: { x: 0, y: strip.y - 80, width: 390, height: 160 } });
  console.log('CONSOLE', consoleMsgs.filter((m) => !m.includes('[HMR]') && !m.includes('React DevTools')).join('\n'));
  await browser.close();
})();
