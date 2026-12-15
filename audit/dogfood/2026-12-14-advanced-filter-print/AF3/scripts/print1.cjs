const { open } = require('./lib.cjs');
const P = require('./printlib.cjs');
const log = (...a) => console.log(...a);
const tag = process.argv[2] || 'dev';
const focus = (page) => page.evaluate(() => { const a = document.activeElement; return a ? `${a.tagName}.${String(a.className).split(' ')[0]}[${a.getAttribute('aria-label') || ''}] "${(a.textContent || '').slice(0, 20)}"` : null; });

(async () => {
  const { browser, page, logs } = await open('fail=0');
  await P.installPrintSpy(page);

  // 1) 100 万行のまま → tooMany
  await page.locator('.ssg-body-cell').nth(14).click();
  let t0 = Date.now();
  let r = await page.evaluate(() => window.__af3.grid.print({ title: '取引明細' }));
  log('1M print', JSON.stringify(r), Date.now() - t0, 'ms');
  await page.waitForTimeout(200);
  const notice = await page.evaluate(() => [...document.querySelectorAll('[role="status"], [role="alert"], .ssg-notice, [class*="notice"]')].map((e) => `${e.className}: ${e.textContent}`).filter((s) => s.trim().length > 3));
  log('notice', JSON.stringify(notice), 'focus', await focus(page));
  await page.screenshot({ path: `/tmp/dogfood-afp/AF3/shots/${tag}-print-toomany.png` });

  // 2) 詳細フィルターで 12,000 行くらい: 日付 2026-03-01〜2026-03-09 → 確かめの画面
  await page.evaluate(() => window.__af3.grid.applyState({ filters: { advancedFilter: { join: 'and', items: [{ columnKey: 'date', filter: { kind: 'dateSet', condition: { mode: 'range', from: '2026-03-01', to: '2026-03-09' }, set: null } }] } } }));
  await page.waitForTimeout(800);
  const shown = await page.evaluate(() => window.__af3.grid.getRowCounts().shown);
  log('shown', shown);
  await page.locator('.ssg-body-cell').nth(14).click();
  const pending = page.evaluate(() => window.__af3.grid.print({ title: '3 月上旬' }).then((x) => (window.__lastPrint = x)));
  await page.waitForTimeout(500);
  const dlg = await page.evaluate(() => {
    const d = document.querySelector('dialog, .ssg-print-confirm');
    if (!d) return null;
    const lab = d.getAttribute('aria-labelledby');
    return { tag: d.tagName, open: d.open, modal: d.matches(':modal'), role: d.getAttribute('role'), label: d.getAttribute('aria-label'), labelledby: lab && document.getElementById(lab)?.textContent, describedby: d.getAttribute('aria-describedby') && document.getElementById(d.getAttribute('aria-describedby'))?.textContent, text: d.textContent, html: d.outerHTML.slice(0, 1200) };
  });
  log('confirm', JSON.stringify(dlg));
  log('focus in confirm', await focus(page));
  await page.screenshot({ path: `/tmp/dogfood-afp/AF3/shots/${tag}-print-confirm.png` });
  // 2 回目の print は cancelled
  const r2 = await page.evaluate(() => window.__af3.grid.print());
  log('2nd print while confirming', JSON.stringify(r2));
  // Esc で閉じる
  await page.keyboard.press('Escape');
  await pending;
  log('after Esc result', JSON.stringify(await page.evaluate(() => window.__lastPrint)), 'focus', await focus(page));

  // 3) 印刷する → opened
  const pending2 = page.evaluate(() => window.__af3.grid.print({ title: '3 月上旬' }).then((x) => (window.__lastPrint = x)));
  await page.waitForTimeout(400);
  t0 = Date.now();
  await page.locator('.ssg-print-confirm-continue').click();
  await pending2;
  log('continue result', JSON.stringify(await page.evaluate(() => window.__lastPrint)), Date.now() - t0, 'ms');
  await page.waitForTimeout(300);
  log('iframe events', JSON.stringify(await page.evaluate(() => window.__iframeEvents)), 'iframes now', await page.locator('iframe').count(), 'focus', await focus(page));
  const html12k = await page.evaluate(() => window.__prints.at(-1)?.html);
  log('html length', html12k?.length);
  if (html12k) log('pdf', await P.htmlToPng(browser, html12k, `${tag}-p12k`, 2));

  // 4) 3,000 行くらい: 3 月 1〜2 日
  await page.evaluate(() => window.__af3.grid.applyState({ filters: { advancedFilter: { join: 'and', items: [{ columnKey: 'date', filter: { kind: 'dateSet', condition: { mode: 'range', from: '2026-03-01', to: '2026-03-02' }, set: null } }, { columnKey: 'amount', filter: { kind: 'number', raw: '1000 以上', parsed: { mode: 'comparison', operator: '>=', value: 1000 } } }] } } }));
  await page.waitForTimeout(800);
  log('shown', await page.evaluate(() => window.__af3.grid.getRowCounts().shown));
  for (let i = 0; i < 2; i += 1) {
    t0 = Date.now();
    const rr = await page.evaluate(async () => { const s = performance.now(); const x = await window.__af3.grid.print({ title: '取引明細 3 月 1〜2 日' }); return { x, ms: Math.round(performance.now() - s) }; });
    log('3k print', JSON.stringify(rr), 'wall', Date.now() - t0);
    await page.waitForTimeout(400);
  }
  const html3k = await page.evaluate(() => window.__prints.at(-1)?.html);
  log('pdf', await P.htmlToPng(browser, html3k, `${tag}-p3k`, 3));
  // 中身: 印刷の行数と見出しの繰り返し
  log('print rows', await page.evaluate((h) => { const d = new DOMParser().parseFromString(h, 'text/html'); return { trs: d.querySelectorAll('tbody tr').length, thead: d.querySelectorAll('thead').length, title: d.title, summary: [...d.querySelectorAll('p, div')].map((e) => e.textContent).filter((t) => t.includes('行')).slice(0, 3) }; }, html3k));

  // 5) printShortcut: セルで Ctrl+P
  await page.locator('.ssg-body-cell').nth(14).click();
  const n0 = await page.evaluate(() => window.__prints.length);
  const dp = await page.evaluate(() => new Promise((res) => { window.addEventListener('keydown', (e) => setTimeout(() => res(e.defaultPrevented), 0), { once: true, capture: false }); }).then((v) => (window.__dp = v)) && true);
  await page.keyboard.press('Control+p');
  await page.waitForTimeout(1500);
  log('Ctrl+P in grid: prints +', (await page.evaluate(() => window.__prints.length)) - n0, 'focus', await focus(page));
  // 編集中の Ctrl+P(確定してから)
  await page.locator('.ssg-body-cell').nth(14).dblclick();
  await page.waitForTimeout(200);
  await page.keyboard.press('Control+a');
  await page.keyboard.type('印刷前の打ちかけ', { delay: 10 });
  const n1 = await page.evaluate(() => window.__prints.length);
  await page.keyboard.press('Control+p');
  await page.waitForTimeout(1500);
  const lastHtml = await page.evaluate(() => window.__prints.at(-1)?.html || '');
  log('Ctrl+P while editing: prints +', (await page.evaluate(() => window.__prints.length)) - n1, 'contains typed?', lastHtml.includes('印刷前の打ちかけ'), 'editor open?', await page.locator('.ssg-cell-editor-input').count(), 'focus', await focus(page));
  // グリッドの外の Ctrl+P
  await page.locator('h1').click();
  const n2 = await page.evaluate(() => window.__prints.length);
  await page.keyboard.press('Control+p');
  await page.waitForTimeout(800);
  log('Ctrl+P outside: prints +', (await page.evaluate(() => window.__prints.length)) - n2);
  // Ctrl+Shift+P
  await page.locator('.ssg-body-cell').nth(14).click();
  const n3 = await page.evaluate(() => window.__prints.length);
  await page.keyboard.press('Control+Shift+P');
  await page.waitForTimeout(800);
  log('Ctrl+Shift+P: prints +', (await page.evaluate(() => window.__prints.length)) - n3);

  // 6) 0 件 → empty
  await page.evaluate(() => window.__af3.grid.applyState({ filters: { advancedFilter: { join: 'and', items: [{ columnKey: 'memo', filter: { kind: 'text', value: 'ありえない文字列' } }] } } }));
  await page.waitForTimeout(800);
  await page.locator('.ssg-bar-input').first().click();
  log('empty', JSON.stringify(await page.evaluate(() => window.__af3.grid.print())));
  await page.waitForTimeout(200);
  log('notice', JSON.stringify(await page.evaluate(() => [...document.querySelectorAll('[role="status"], [role="alert"]')].map((e) => `${e.className}: ${e.textContent}`).filter((s) => s.trim().length > 3))));
  await page.screenshot({ path: `/tmp/dogfood-afp/AF3/shots/${tag}-print-empty.png` });
  log('LOGS\n' + logs.filter((l) => !l.includes('[vite]') && !l.includes('DevTools')).join('\n'));
  await browser.close();
})().catch((e) => { console.error(e); process.exit(1); });
