const { open } = require('./lib.cjs');
(async () => {
  const { browser, page, consoleMsgs } = await open('/variants/badkey');
  const cell = (k, c) => page.locator(`.ssg-body-row[data-row-key="${k}"] [data-ssg-col-key="${c}"]`).first();
  const st = () => page.evaluate(() => ({ strip: document.querySelector('.ssg-row-edit-strip')?.textContent ?? null, errs: [...document.querySelectorAll('.ssg-body-cell--row-edit-error')].map((e) => e.getAttribute('data-ssg-col-key')), ae: document.activeElement?.className?.split?.(' ')[0], log: window.__bk.log.slice(), r2: window.__bk.rows().find((r) => r.id === 2).hours, r3: window.__bk.rows().find((r) => r.id === 3).hours }));
  for (const [k, v] of [[2, '11'], [3, '7']]) {
    await cell(k, 'hours').dblclick();
    await page.keyboard.press('Control+a'); await page.keyboard.type(v);
    await page.keyboard.press('Enter');
    await page.waitForTimeout(300);
    console.log(`row ${k} hours=${v} Enter`, JSON.stringify(await st()));
    await page.locator('.ssg-row-edit-strip-messages button').first().click().catch(() => {});
    await page.waitForTimeout(200);
    console.log('  click message', JSON.stringify(await st()));
    await page.keyboard.press('Escape'); await page.waitForTimeout(200);
  }
  await page.screenshot({ path: 'e2e/shots/27-badkey.png' });
  console.log('CONSOLE', consoleMsgs.filter((m) => !m.includes('[HMR]') && !m.includes('React DevTools')).join('\n'));
  await browser.close();
})();
