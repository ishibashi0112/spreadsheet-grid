// キーボードだけで行の編集を確かめる(editMode="row")
const { open } = require('./lib.cjs');
const Q = process.env.Q || 'rowEdit=1&n=1000';
(async () => {
  const { browser, page, consoleMsgs } = await open(Q, { reducedMotion: 'reduce' });
  const out = [];
  const say = (...a) => { const s = a.map((x) => (typeof x === 'string' ? x : JSON.stringify(x))).join(' '); out.push(s); console.log(s); };
  const ae = () => page.evaluate(() => {
    const a = document.activeElement;
    const cell = a.closest('[data-ssg-col-key]');
    return `${a.tagName}${a.type ? '[' + a.type + ']' : ''} ${a.getAttribute('data-ssg-row-edit-button') ? 'btn=' + a.getAttribute('data-ssg-row-edit-button') : ''} label=${a.getAttribute('aria-label')} cell=${cell ? cell.getAttribute('data-ssg-col-key') : ''} val=${(a.value ?? '').toString().slice(0, 30)}`;
  });
  const logs = () => page.evaluate(() => window.__rh3.log.map((l) => ({ t: l.type ?? l[0] ?? l.kind, ...l })).slice(-20));
  const logCount = (type) => page.evaluate((type) => window.__rh3.log.filter((l) => JSON.stringify(l).includes(`"${type}"`)).length, type);
  const row = (i) => page.evaluate((i) => { const r = window.__rh3.getRows()[i]; return r && { id: r.id, date: r.date, dept: r.dept, account: r.account, memo: r.memo, amount: r.amount, staff: r.staff, status: r.status }; }, i);
  const strip = () => page.evaluate(() => {
    const s = document.querySelector('.ssg-row-edit-strip');
    if (!s) return null;
    const r = s.getBoundingClientRect();
    return { text: s.innerText.replace(/\n/g, ' | '), top: Math.round(r.top), bottom: Math.round(r.bottom), left: Math.round(r.left), right: Math.round(r.right), role: s.getAttribute('role'), label: s.getAttribute('aria-label'), live: s.querySelector('[aria-live]')?.getAttribute('aria-live'), errCells: [...document.querySelectorAll('.ssg-body-cell--row-edit-error')].map((c) => c.getAttribute('data-ssg-col-key') + ':' + c.getAttribute('aria-invalid')), editRows: [...document.querySelectorAll('.ssg-body-row--row-editing')].map((e) => e.getAttribute('data-pane') + '@' + e.getAttribute('aria-rowindex') + ' ' + Math.round(e.getBoundingClientRect().top) + '-' + Math.round(e.getBoundingClientRect().bottom)) };
  });
  const lastLog = async (n = 6) => (await page.evaluate((n) => window.__rh3.log.slice(-n), n));

  // 1) Tab でグリッドへ入る
  await page.focus('[data-testid="save-all"]');
  for (let i = 0; i < 6; i++) { await page.keyboard.press('Tab'); if ((await ae()).startsWith('DIV')) { const c = await page.evaluate(() => document.activeElement.className); if (c.includes('ssg-shell')) break; } }
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('ArrowRight');
  await page.waitForTimeout(100);
  say('active', await page.evaluate(() => window.__rh3.gridRef.current.getActiveCell()));
  const before = await row(1);
  say('row1 before', before);
  await page.keyboard.press('F2');
  await page.waitForTimeout(300);
  say('F2 ->', await ae());
  say('strip', await strip());
  // 2) Tab で欄を回る
  const stops = [];
  for (let i = 0; i < 10; i++) { await page.keyboard.press('Tab'); await page.waitForTimeout(120); stops.push(await ae()); }
  say('Tab stops:\n  ' + stops.join('\n  '));
  const bstops = [];
  for (let i = 0; i < 10; i++) { await page.keyboard.press('Shift+Tab'); await page.waitForTimeout(120); bstops.push(await ae()); }
  say('Shift+Tab stops:\n  ' + bstops.join('\n  '));
  say('log after tabbing', await lastLog(4));
  await browser.close();
  console.log('console', consoleMsgs.filter((m) => !/vite|DevTools|React DevTools/.test(m.text)));
})();
