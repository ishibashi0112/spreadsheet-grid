const { open } = require('./lib.cjs');
const Q = process.env.Q || 'rowEdit=1&n=1000';
(async () => {
  const { browser, page } = await open(Q, { reducedMotion: 'reduce' });
  const draft = () => page.evaluate(() => [...document.querySelectorAll('.ssg-body-row--row-editing[data-pane=center], .ssg-body-row--row-editing[data-pane=right]')].flatMap((r) => [...r.querySelectorAll('[data-ssg-col-key]')]).map((c) => c.getAttribute('data-ssg-col-key') + '=' + c.innerText.slice(0, 14)).join(' / '));
  const ae = () => page.evaluate(() => { const a = document.activeElement; return `${a.tagName} ${a.getAttribute('aria-label') || a.className.slice(0, 20)} val=${(a.value ?? '').toString().slice(0, 30)}`; });
  // 摘要に打って Tab、すぐに金額を打つ
  for (const delay of [0, 5, 20]) {
    await page.evaluate(() => { const g = window.__rh3.gridRef.current; g.setActiveCell({ row: 50, col: 4 }); g.focus(); });
    await page.waitForTimeout(200);
    await page.keyboard.press('F2'); await page.waitForTimeout(200);
    await page.keyboard.press('Control+a');
    await page.keyboard.type('MEMO', { delay });
    await page.keyboard.press('Tab');
    await page.keyboard.type('12345', { delay });
    await page.waitForTimeout(300);
    console.log(`delay ${delay}: draft ${await draft()} | focus ${await ae()}`);
    await page.keyboard.press('Escape'); await page.waitForTimeout(250);
  }
  await browser.close();
})();
