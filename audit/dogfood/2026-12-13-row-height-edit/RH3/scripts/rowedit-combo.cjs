const { open } = require('./lib.cjs');
(async () => {
  const say = (...a) => console.log(a.map((x) => (typeof x === 'string' ? x : JSON.stringify(x))).join(' '));
  const strip = (page) => page.evaluate(() => { const s = document.querySelector('.ssg-row-edit-strip'); if (!s) return null; const r = s.getBoundingClientRect(); const er = [...document.querySelectorAll('.ssg-body-row--row-editing[data-pane=center]')].map((e) => { const b = e.getBoundingClientRect(); return e.getAttribute('data-row-key') + '/aria' + e.getAttribute('aria-rowindex') + '@' + Math.round(b.top) + '-' + Math.round(b.bottom); }); const bands = [...document.querySelectorAll('.ssg-detail-band')].map((b) => Math.round(b.getBoundingClientRect().top) + '-' + Math.round(b.getBoundingClientRect().bottom)); return { text: s.innerText.replace(/\n/g, ' | '), y: Math.round(r.top) + '-' + Math.round(r.bottom), vis: getComputedStyle(s).visibility, editRow: er, bands }; });
  const newLogsF = (page) => { let mark = 0; return async () => { const l = await page.evaluate((m) => window.__rh3.log.slice(m), mark); mark += l.length; return l.map((x) => x.kind + ' ' + JSON.stringify(x.detail).slice(0, 140)); }; };

  // ページ送り
  {
    const { browser, page } = await open('rowEdit=1&n=1000&page=1', { reducedMotion: 'reduce' });
    const newLogs = newLogsF(page); await newLogs();
    await page.evaluate(() => { const g = window.__rh3.gridRef.current; g.setActiveCell({ row: 3, col: 4 }); g.focus(); });
    await page.keyboard.press('F2'); await page.keyboard.press('Control+a'); await page.keyboard.type('ページを替える前');
    await page.evaluate(() => window.__rh3.gridRef.current.setPage(2)); await page.waitForTimeout(500);
    say('PAGE valid: after setPage(2)', await strip(page), await page.evaluate(() => JSON.stringify(window.__rh3.gridRef.current.getPageInfo())), await newLogs());
    await page.evaluate(() => { const g = window.__rh3.gridRef.current; g.setActiveCell({ row: 55, col: 4 }); g.focus(); });
    await page.keyboard.press('F2'); await page.keyboard.press('Control+a'); await page.keyboard.press('Backspace');
    await page.evaluate(() => window.__rh3.gridRef.current.setPage(3)); await page.waitForTimeout(500);
    say('PAGE invalid: after setPage(3)', await strip(page), await newLogs(), await page.evaluate(() => [...document.querySelectorAll('[role=status]')].map((n) => n.innerText).filter(Boolean).join('|')));
    // ページ送りのボタンをキーボードで(編集中に Tab で帯 → ...)
    await browser.close();
  }
  // 展開行 + 行の編集
  {
    const { browser, page } = await open('rowEdit=1&n=1000&detail=1', { reducedMotion: 'reduce' });
    const newLogs = newLogsF(page); await newLogs();
    await page.evaluate(() => { const g = window.__rh3.gridRef.current; const k = window.__rh3.getRows()[2].id; g.setDetailRowExpanded(k, true); g.setActiveCell({ row: 2, col: 4 }); g.focus(); });
    await page.waitForTimeout(300);
    await page.keyboard.press('F2'); await page.waitForTimeout(300);
    say('DETAIL: strip vs band', await strip(page));
    await page.screenshot({ path: '/tmp/dogfood-rh/RH3/shots/rowedit-detail.png' });
    // 帯の保存ボタンへ Tab で行き、Enter
    for (let i = 0; i < 6; i++) await page.keyboard.press('Tab');
    say('focus', await page.evaluate(() => document.activeElement.getAttribute('data-ssg-row-edit-button') || document.activeElement.getAttribute('aria-label')));
    await page.keyboard.press('Tab');
    say('focus after cancel', await page.evaluate(() => document.activeElement.getAttribute('data-ssg-row-edit-button') || document.activeElement.getAttribute('aria-label')));
    await page.keyboard.press('Escape'); await page.waitForTimeout(200);
    say('logs', await newLogs());
    await browser.close();
  }
  // 行グループ + 行の編集
  {
    const { browser, page } = await open('rowEdit=1&n=1000&group=1', { reducedMotion: 'reduce' });
    const newLogs = newLogsF(page); await newLogs();
    await page.evaluate(() => { const g = window.__rh3.gridRef.current; g.setActiveCell({ row: 2, col: 4 }); g.focus(); });
    await page.keyboard.press('F2'); await page.keyboard.press('Control+a'); await page.keyboard.type('グループの中');
    await page.keyboard.press('Tab'); await page.keyboard.press('Control+a'); await page.keyboard.type('1000');
    await page.waitForTimeout(200);
    say('GROUP strip', await strip(page));
    await page.keyboard.press('Enter'); await page.waitForTimeout(400);
    say('GROUP after save', await newLogs());
    // グループ行で F2
    await page.evaluate(() => { const g = window.__rh3.gridRef.current; g.setActiveCell({ row: 0, col: 4 }); g.focus(); });
    await page.keyboard.press('F2'); await page.waitForTimeout(200);
    say('F2 on group row', await strip(page), await page.evaluate(() => document.activeElement.tagName + ' ' + document.activeElement.getAttribute('aria-label')), await newLogs());
    await page.screenshot({ path: '/tmp/dogfood-rh/RH3/shots/rowedit-group.png' });
    await browser.close();
  }
  // ラベル行 + 行の編集
  {
    const { browser, page } = await open('rowEdit=1&n=3000&label=1', { reducedMotion: 'reduce' });
    const newLogs = newLogsF(page); await newLogs();
    const li = await page.evaluate(() => window.__rh3.getRows().findIndex((r, i) => i > 900 && r.kind === 'label'));
    await page.evaluate((li) => { const g = window.__rh3.gridRef.current; g.setActiveCell({ row: li - 1, col: 4 }, { scrollIntoView: true }); g.focus(); }, li);
    await page.keyboard.press('F2'); await page.keyboard.press('Control+a'); await page.keyboard.type('ラベル行の上');
    await page.keyboard.press('Enter'); await page.waitForTimeout(400);
    say('LABEL save + Enter move', await page.evaluate(() => JSON.stringify(window.__rh3.gridRef.current.getActiveCell())), 'label at', li, await newLogs());
    await browser.close();
  }
})();
