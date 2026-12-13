const { open } = require('./lib.cjs');
(async () => {
  const { browser, page } = await open('rowEdit=1&n=1000', { reducedMotion: 'reduce' });
  const say = (...a) => console.log(a.map((x) => (typeof x === 'string' ? x : JSON.stringify(x))).join(' '));
  const ae = () => page.evaluate(() => { const a = document.activeElement; return `${a.tagName} ${a.getAttribute('data-ssg-row-edit-button') || ''} ${a.getAttribute('aria-label') || a.className.slice(0, 30)} invalid=${a.getAttribute('aria-invalid')} desc=${a.getAttribute('aria-describedby')}/${a.getAttribute('aria-description')} val=${(a.value ?? '').toString().slice(0, 30)}`; });
  let mark = 0;
  const newLogs = async () => { const l = await page.evaluate((m) => window.__rh3.log.slice(m), mark); mark += l.length; return l.map((x) => x.kind + ' ' + JSON.stringify(x.detail).slice(0, 120)); };
  await newLogs();
  await page.evaluate(() => { const g = window.__rh3.gridRef.current; g.setActiveCell({ row: 4, col: 5 }); g.focus(); });
  await page.keyboard.press('F2'); await page.keyboard.press('Control+a'); await page.keyboard.type('0');
  await page.keyboard.press('Enter'); await page.waitForTimeout(300);
  say('error; focus', await ae());
  await page.keyboard.press('Shift+Tab'); await page.waitForTimeout(100); await page.keyboard.press('Tab'); await page.waitForTimeout(100);
  say('back to error field via Tab; focus', await ae());
  // マウスでメッセージを押す
  await page.keyboard.press('Shift+Tab'); await page.waitForTimeout(100);
  await page.click('.ssg-row-edit-strip-error'); await page.waitForTimeout(200);
  say('clicked message; focus', await ae());
  // 帯のボタンにフォーカスして Ctrl+Z
  for (let i = 0; i < 3; i++) await page.keyboard.press('Tab');
  say('focus', await ae());
  await page.keyboard.press('Control+z'); await page.waitForTimeout(300);
  say('Ctrl+Z on strip button; strip', await page.evaluate(() => !!document.querySelector('.ssg-row-edit-strip')), 'focus', await ae());
  say('logs', await newLogs());
  // 取消ボタンを Enter で
  await page.evaluate(() => { const g = window.__rh3.gridRef.current; g.setActiveCell({ row: 6, col: 5 }); g.focus(); });
  await page.keyboard.press('F2'); await page.keyboard.press('Control+a'); await page.keyboard.type('321');
  for (let i = 0; i < 4; i++) await page.keyboard.press('Tab');
  say('focus', await ae());
  await page.keyboard.press('Enter'); await page.waitForTimeout(300);
  say('Enter on cancel button; strip', await page.evaluate(() => !!document.querySelector('.ssg-row-edit-strip')), 'focus', await ae(), 'amount', await page.evaluate(() => window.__rh3.getRows()[6].amount));
  say('logs', await newLogs());
  // 保存ボタンを Space で
  await page.evaluate(() => { const g = window.__rh3.gridRef.current; g.setActiveCell({ row: 7, col: 5 }); g.focus(); });
  await page.keyboard.press('F2'); await page.keyboard.press('Control+a'); await page.keyboard.type('654');
  for (let i = 0; i < 3; i++) await page.keyboard.press('Tab');
  say('focus', await ae());
  await page.keyboard.press('Space'); await page.waitForTimeout(300);
  say('Space on save button; strip', await page.evaluate(() => !!document.querySelector('.ssg-row-edit-strip')), 'focus', await ae(), 'amount', await page.evaluate(() => window.__rh3.getRows()[7].amount), 'active', await page.evaluate(() => JSON.stringify(window.__rh3.gridRef.current.getActiveCell())));
  say('logs', await newLogs());
  await browser.close();
})();
