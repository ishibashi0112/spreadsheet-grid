const { open } = require('../scripts/lib.cjs');
(async () => {
  const { browser, page, consoleMsgs } = await open('rowEdit=1&n=1000', { reducedMotion: 'reduce' });
  const ae = () => page.evaluate(() => { const a = document.activeElement; return `${a.tagName} ${a.getAttribute('aria-label') || a.getAttribute('data-ssg-row-edit-button') || a.className.slice(0, 18)} val=${a.value ?? ''}`; });
  const lb = () => page.evaluate(() => (document.querySelector('[role=listbox]') ? 'listbox open' : 'no listbox'));
  const logs = () => page.evaluate(() => window.__rh3.log.filter((l) => l.kind !== 'fetched').map((l) => l.kind + ' ' + JSON.stringify(l.detail).slice(0, 90)));
  const draft = () => page.evaluate(() => [...document.querySelectorAll('.ssg-body-row--row-editing[data-pane=center] [data-ssg-col-key]')].map((c) => c.getAttribute('data-ssg-col-key') + '=' + c.innerText.slice(0, 10)).join(' / '));
  for (const how of ['type-to-filter', 'alt-down']) {
    await page.evaluate(() => { window.__rh3.log.length = 0; const g = window.__rh3.gridRef.current; g.setActiveCell({ row: 30, col: 4 }); g.focus(); });
    await page.waitForTimeout(200);
    await page.keyboard.press('F2'); await page.waitForTimeout(200);
    await page.keyboard.press('Control+a'); await page.keyboard.type('Esc の前に直した摘要');
    await page.keyboard.press('Tab'); await page.waitForTimeout(150); await page.keyboard.press('Tab'); await page.waitForTimeout(250); // 担当(選択)
    if (how === 'type-to-filter') { await page.keyboard.type('高'); } else { await page.keyboard.press('Alt+ArrowDown'); }
    await page.waitForTimeout(250);
    console.log(`[${how}] before Esc:`, await ae(), '|', await lb(), '| draft', await draft());
    await page.keyboard.press('Escape'); await page.waitForTimeout(300);
    console.log(`[${how}] after Esc :`, await ae(), '|', await lb(), '| editing?', await page.evaluate(() => !!document.querySelector('.ssg-row-edit-strip')), '| draft', await draft());
    console.log('   logs', JSON.stringify(await logs()));
    await page.keyboard.press('Escape'); await page.waitForTimeout(200);
  }
  // セル単位の表では一覧を開いた select の Esc は?(比べる)
  console.log('console', consoleMsgs.filter((m) => !/vite|DevTools/.test(m.text)));
  await browser.close();
})();
