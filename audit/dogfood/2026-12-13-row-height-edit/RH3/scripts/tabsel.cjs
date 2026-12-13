const { open } = require('./lib.cjs');
const Q = process.env.Q || 'rowEdit=1&n=1000';
(async () => {
  const { browser, page } = await open(Q, { reducedMotion: 'reduce' });
  const info = () => page.evaluate(() => { const a = document.activeElement; let sel = '?'; try { sel = a.selectionStart + '-' + a.selectionEnd + '/' + (a.value || '').length; } catch (e) { sel = 'n/a(' + a.type + ')'; } return `${a.getAttribute('aria-label')} sel=${sel} val=${(a.value || '').slice(0, 20)}`; });
  await page.evaluate(() => { const g = window.__rh3.gridRef.current; g.setActiveCell({ row: 60, col: 1 }); g.focus(); });
  await page.waitForTimeout(200);
  await page.keyboard.press('F2'); await page.waitForTimeout(200);
  console.log('F2   :', await info());
  for (let i = 0; i < 6; i++) { await page.keyboard.press('Tab'); await page.waitForTimeout(250); console.log('Tab  :', await info()); }
  for (let i = 0; i < 3; i++) { await page.keyboard.press('Shift+Tab'); await page.waitForTimeout(250); console.log('S-Tab:', await info()); }
  // 金額の欄に Tab で来て打つ
  await page.keyboard.press('Escape'); await page.waitForTimeout(200);
  await page.evaluate(() => { const g = window.__rh3.gridRef.current; g.setActiveCell({ row: 61, col: 4 }); g.focus(); });
  await page.keyboard.press('F2'); await page.waitForTimeout(200);
  await page.keyboard.press('Tab'); await page.waitForTimeout(300);
  await page.keyboard.type('500');
  console.log('amount after Tab (wait 300) + type 500:', await page.evaluate(() => document.activeElement.value));
  await page.keyboard.press('Shift+Tab'); await page.waitForTimeout(300);
  await page.keyboard.type('X');
  console.log('memo after Shift+Tab + type X:', await page.evaluate(() => document.activeElement.value.slice(-12)));
  await page.keyboard.press('Shift+Tab'); await page.waitForTimeout(300);
  await page.keyboard.type('会');
  console.log('account after Shift+Tab + type 会:', await page.evaluate(() => document.activeElement.value), await page.evaluate(() => document.querySelector('[role=listbox]')?.innerText.slice(0, 40)));
  await page.keyboard.press('Escape'); await page.waitForTimeout(200);
  await browser.close();
})();
