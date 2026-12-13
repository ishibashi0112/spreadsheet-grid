// 速く打つ: Tab と文字を待たずに続けて送る
const { open } = require('./lib.cjs');
const Q = process.env.Q || 'rowEdit=1&n=1000';
(async () => {
  const { browser, page, consoleMsgs } = await open(Q, { reducedMotion: 'reduce' });
  const ae = () => page.evaluate(() => { const a = document.activeElement; return `${a.tagName} ${a.getAttribute('data-ssg-row-edit-button') || ''} ${a.getAttribute('aria-label') || a.className.slice(0, 20)} val=${(a.value ?? '').toString().slice(0, 30)}`; });
  const draft = () => page.evaluate(() => [...document.querySelectorAll('.ssg-body-row--row-editing[data-pane]')].flatMap((r) => [...r.querySelectorAll('[data-ssg-col-key]')]).map((c) => c.getAttribute('data-ssg-col-key') + '=' + c.innerText.slice(0, 14)).join(' / '));
  // 1) Tab を 7 回すぐに
  for (let trial = 0; trial < 3; trial++) {
    await page.evaluate((r) => { const g = window.__rh3.gridRef.current; g.setActiveCell({ row: r, col: 1 }); g.focus(); }, 20 + trial);
    await page.waitForTimeout(150);
    await page.keyboard.press('F2'); 
    for (let i = 0; i < 7; i++) await page.keyboard.press('Tab');
    await page.waitForTimeout(300);
    console.log(`trial ${trial}: after F2 + 7 quick Tabs -> ${await ae()} (expected: save button)`);
    await page.keyboard.press('Escape'); await page.waitForTimeout(200);
  }
  // 2) 値を打って Tab、を待たずに続ける(金額 → 担当 → 状態 は select)
  await page.evaluate(() => { const g = window.__rh3.gridRef.current; g.setActiveCell({ row: 30, col: 4 }); g.focus(); });
  await page.waitForTimeout(150);
  await page.keyboard.press('F2');
  await page.keyboard.press('Control+a'); await page.keyboard.type('memo-quick');
  await page.keyboard.press('Tab'); await page.keyboard.press('Control+a'); await page.keyboard.type('777');
  await page.keyboard.press('Tab'); await page.keyboard.press('Tab');
  await page.waitForTimeout(300);
  console.log('quick typing draft:', await draft(), '| focus', await ae());
  await page.keyboard.press('Escape'); await page.waitForTimeout(200);
  // 3) 打ち始めの最初の数文字(ASCII を速く)
  await page.evaluate(() => { const g = window.__rh3.gridRef.current; g.setActiveCell({ row: 31, col: 4 }); g.focus(); });
  await page.waitForTimeout(150);
  await page.keyboard.type('abcdef');
  await page.waitForTimeout(300);
  console.log('typed start abcdef ->', await ae());
  await page.keyboard.press('Escape'); await page.waitForTimeout(200);
  // セル単位でも同じか
  console.log(consoleMsgs.filter((m) => !/vite|DevTools/.test(m.text)));
  await browser.close();
})();
