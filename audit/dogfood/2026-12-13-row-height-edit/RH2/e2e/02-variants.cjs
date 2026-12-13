const { open, rowRects } = require('./lib.cjs');
(async () => {
  for (const v of ['std', 'heights', 'edit', 'both', 'validateonly', 'validateonlyedit', 'plain']) {
    const { browser, page, consoleMsgs } = await open('/variants/' + v);
    await page.waitForTimeout(800);
    const rects = await rowRects(page);
    const heights = (rects.center || []).slice(0, 6).map((r) => r.h).join(',');
    // try a row edit: double-click hours cell of row 2 (key 2), type, Enter
    const cell = page.locator('.ssg-body-row[data-row-key="2"] [data-ssg-col-key="hours"]').first();
    await cell.dblclick();
    await page.waitForTimeout(200);
    await page.keyboard.press('Control+A');
    await page.keyboard.type('0');
    await page.keyboard.press('Enter');
    await page.waitForTimeout(400);
    const strip = await page.locator('.ssg-row-edit-strip').count();
    const vlog = await page.evaluate(() => window.__variantLog || []);
    const hoursNow = await cell.textContent();
    const edErr = await page.locator('.ssg-body-cell--row-edit-error').count();
    const notice = await page.evaluate(() => [...document.querySelectorAll('[role="status"], .ssg-grid-notice, [class*="notice"]')].map((e) => e.className + ':' + e.textContent).filter((s) => s.length < 300));
    console.log(`== ${v}: heights=${heights} strip=${strip} errCells=${edErr} hoursCell="${hoursNow}" log=${JSON.stringify(vlog)}`);
    console.log('   notice', JSON.stringify(notice));
    for (const m of consoleMsgs.filter((m) => !m.includes('React DevTools') && !m.includes('[HMR]'))) console.log('   ', m.slice(0, 400));
    await page.screenshot({ path: `e2e/shots/02-${v}.png` });
    await browser.close();
  }
})();
