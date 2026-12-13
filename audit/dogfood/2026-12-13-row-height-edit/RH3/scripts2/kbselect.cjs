// キーボードだけ: 選択の欄で候補を選ぶ Enter / 一覧を閉じる Esc が行の保存 / 取消にならないか
const { open } = require('../scripts/lib.cjs');
const Q = process.env.Q || 'rowEdit=1';
(async () => {
  const { browser, page, consoleMsgs } = await open(Q, { reducedMotion: 'reduce' });
  const ae = () => page.evaluate(() => { const a = document.activeElement; return `${a.tagName} ${a.getAttribute('aria-label') || a.getAttribute('data-ssg-row-edit-button') || a.className.slice(0, 18)} val=${a.value ?? ''} expanded=${a.getAttribute('aria-expanded')}`; });
  const lb = () => page.evaluate(() => { const l = document.querySelector('[role=listbox]'); return l ? 'listbox open, active=' + (document.getElementById(document.activeElement.getAttribute('aria-activedescendant') || '')?.innerText || '?') : 'no listbox'; });
  const logs = () => page.evaluate(() => window.__rh3.log.filter((l) => l.kind !== 'fetched').map((l) => l.kind + ' ' + JSON.stringify(l.detail).slice(0, 140)));
  const draft = () => page.evaluate(() => [...document.querySelectorAll('.ssg-body-row--row-editing[data-pane=center] [data-ssg-col-key]')].map((c) => c.getAttribute('data-ssg-col-key') + '=' + c.innerText.slice(0, 10)).join(' / '));
  const R = 700000;
  await page.evaluate((R) => { const g = window.__rh3.gridRef.current; g.setActiveCell({ row: R, col: 2 }, { scrollIntoView: true }); g.focus(); }, R);
  await page.waitForTimeout(400);
  const before = await page.evaluate((R) => JSON.stringify(window.__rh3.getRows()[R]), R);
  console.log('before', before);
  // 摘要を先に直しておく(下書きに入る)
  await page.keyboard.press('ArrowRight'); await page.keyboard.press('ArrowRight');
  await page.keyboard.press('F2'); await page.waitForTimeout(200);
  await page.keyboard.press('Control+a'); await page.keyboard.type('キーボードだけで直した摘要');
  await page.keyboard.press('Shift+Tab'); await page.waitForTimeout(150);
  await page.keyboard.press('Shift+Tab'); await page.waitForTimeout(250);
  console.log('on dept:', await ae(), '|', await lb());
  await page.keyboard.press('Alt+ArrowDown'); await page.waitForTimeout(200);
  console.log('Alt+Down:', await ae(), '|', await lb());
  await page.keyboard.press('ArrowDown'); await page.keyboard.press('ArrowDown'); await page.waitForTimeout(150);
  console.log('Down x2:', await ae(), '|', await lb());
  await page.keyboard.press('Enter'); await page.waitForTimeout(300);
  console.log('Enter (pick option?):', await ae(), '|', await lb(), '| draft', await draft());
  console.log('rows changed?', (await page.evaluate((R) => JSON.stringify(window.__rh3.getRows()[R]), R)) !== before, 'logs', JSON.stringify(await logs()));
  // 一覧を開いて Esc で閉じる
  const st = await page.evaluate(() => !!document.querySelector('.ssg-row-edit-strip'));
  if (st) {
    await page.keyboard.press('Tab'); await page.waitForTimeout(250);
    console.log('Tab -> ', await ae(), '|', await lb());
    await page.keyboard.press('Alt+ArrowDown'); await page.waitForTimeout(200);
    console.log('open list:', await lb());
    await page.keyboard.press('Escape'); await page.waitForTimeout(300);
    console.log('Esc with list open:', await ae(), '|', await lb(), '| still editing?', await page.evaluate(() => !!document.querySelector('.ssg-row-edit-strip')), '| draft', await draft());
    console.log('logs', JSON.stringify(await logs()));
  }
  console.log('console', consoleMsgs.filter((m) => !/vite|DevTools/.test(m.text)));
  await browser.close();
})();
