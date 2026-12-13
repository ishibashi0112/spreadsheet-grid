const { open } = require('../scripts/lib.cjs');
(async () => {
  const { browser, page, consoleMsgs } = await open('rowEdit=1&n=1000', { reducedMotion: 'reduce' });
  const ae = () => page.evaluate(() => { const a = document.activeElement; return `${a.tagName} ${a.getAttribute('aria-label') || a.getAttribute('data-ssg-row-edit-button') || a.className.slice(0, 18)} val=${a.value ?? ''}`; });
  const logs = () => page.evaluate(() => { const l = window.__rh3.log.filter((l) => l.kind !== 'fetched').map((l) => l.kind + ' ' + JSON.stringify(l.detail).slice(0, 100)); window.__rh3.log.length = 0; return l; });
  const editing = () => page.evaluate(() => !!document.querySelector('.ssg-row-edit-strip'));
  const draftAmount = () => page.evaluate(() => document.querySelector('.ssg-body-row--row-editing[data-pane=center] [data-ssg-col-key=amount]')?.innerText);
  for (const [label, target, key] of [['save button', 'save', 'Control+z'], ['cancel button', 'cancel', 'Control+z'], ['save button Meta', 'save', 'Meta+z'], ['field (nothing typed in it)', 'field', 'Control+z']]) {
    await logs();
    await page.evaluate(() => { const g = window.__rh3.gridRef.current; g.setActiveCell({ row: 12, col: 5 }); g.focus(); });
    await page.waitForTimeout(150);
    await page.keyboard.press('F2'); await page.waitForTimeout(200);
    await page.keyboard.press('Control+a'); await page.keyboard.type('999');
    if (target === 'field') { await page.keyboard.press('Tab'); await page.waitForTimeout(250); }
    else { for (let i = 0; i < (target === 'save' ? 3 : 4); i++) { await page.keyboard.press('Tab'); await page.waitForTimeout(200); } }
    console.log(`[${label}] focus ${await ae()} draft amount ${await draftAmount()}`);
    await page.keyboard.press(key); await page.waitForTimeout(300);
    console.log(`[${label}] after ${key}: focus ${await ae()} editing=${await editing()} draft amount ${await draftAmount()} logs ${JSON.stringify(await logs())}`);
    await page.evaluate(() => window.__rh3.gridRef.current.stopRowEdit({ cancel: true })); await page.waitForTimeout(200);
  }
  await browser.close();
})();
