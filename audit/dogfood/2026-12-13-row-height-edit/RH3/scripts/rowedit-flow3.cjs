const { open } = require('./lib.cjs');
const Q = process.env.Q || 'rowEdit=1&n=1000';
(async () => {
  const { browser, page, consoleMsgs } = await open(Q, { reducedMotion: 'reduce' });
  const say = (...a) => console.log(a.map((x) => (typeof x === 'string' ? x : JSON.stringify(x))).join(' '));
  const ae = () => page.evaluate(() => { const a = document.activeElement; return `${a.tagName}${a.type ? '[' + a.type + ']' : ''} ${a.getAttribute('aria-label') || a.className.slice(0, 30)} val=${(a.value ?? '').toString().slice(0, 40)}`; });
  const rowById = (id) => page.evaluate((id) => { const rs = window.__rh3.getRows(); const i = rs.findIndex((r) => r.id === id); const r = rs[i]; return r && { i, id: r.id, date: r.date, memo: r.memo, amount: r.amount, staff: r.staff, status: r.status }; }, id);
  const strip = () => page.evaluate(() => { const s = document.querySelector('.ssg-row-edit-strip'); if (!s) return null; const r = s.getBoundingClientRect(); const er = [...document.querySelectorAll('.ssg-body-row--row-editing[data-pane=center]')].map((e) => { const b = e.getBoundingClientRect(); return e.getAttribute('aria-rowindex') + '@' + Math.round(b.top) + '-' + Math.round(b.bottom); }); return { text: s.innerText.replace(/\n/g, ' | '), y: Math.round(r.top) + '-' + Math.round(r.bottom), vis: getComputedStyle(s).visibility + '/' + getComputedStyle(s).display, editRow: er }; });
  let mark = 0;
  const newLogs = async () => { const l = await page.evaluate((m) => window.__rh3.log.slice(m), mark); mark += l.length; return l.map((x) => x.kind + ' ' + JSON.stringify(x.detail).slice(0, 200)); };
  const goto = async (r, c) => { await page.evaluate(([r, c]) => { const g = window.__rh3.gridRef.current; g.setActiveCell({ row: r, col: c }, { scrollIntoView: true }); g.focus(); }, [r, c]); await page.waitForTimeout(150); };
  const selAll = () => page.keyboard.press('Control+a');
  const toasts = () => page.evaluate(() => [...document.querySelectorAll('[data-testid=toast], .toast, [role=status]')].map((t) => t.innerText).filter(Boolean).join(' || '));
  await newLogs();

  say('=== J: 表の外(すべて保存ボタン)をマウスで押す');
  await goto(2, 4);
  await page.keyboard.press('F2'); await selAll(); await page.keyboard.type('外を押して保存');
  await page.click('[data-testid="save-all"]'); await page.waitForTimeout(400);
  say('row id3', await rowById(3), 'strip', await strip());
  say('logs', await newLogs());
  await page.waitForTimeout(900);
  say('toasts', await toasts());

  say('=== J2: 表の外の何もない所を押す');
  await goto(2, 5);
  await page.keyboard.press('F2'); await selAll(); await page.keyboard.type('31');
  await page.mouse.click(5, 5); await page.waitForTimeout(400);
  say('row id3', await rowById(3), 'strip', await strip(), 'focus', await ae());
  say('logs', await newLogs());

  say('=== K: 編集中に外から同じ行のほかの欄を変える → 保存で外の値が残るか');
  await goto(3, 4);
  await page.keyboard.press('F2'); await selAll(); await page.keyboard.type('外の更新と重ねる');
  await page.evaluate(() => window.__rh3.externalUpdate(4, { staff: '外から変えた担当', amount: 4444 }));
  await page.waitForTimeout(250);
  say('during edit', await rowById(4), await strip(), await ae());
  await page.keyboard.press('Enter'); await page.waitForTimeout(300);
  say('after save', await rowById(4));
  say('logs', await newLogs());

  say('=== L: 編集中に並べ替え(金額の見出しを押す) → 付いていくか');
  await goto(5, 4);
  await page.keyboard.press('F2'); await selAll(); await page.keyboard.type('並べ替えの間');
  const r = await page.evaluate(() => { const h = [...document.querySelectorAll('.ssg-header-cell')].find((c) => c.innerText.includes('金額')); const b = h.getBoundingClientRect(); return { x: b.left + 20, y: b.top + b.height / 2 }; });
  await page.mouse.click(r.x, r.y); await page.waitForTimeout(500);
  say('after header click', await strip(), 'focus', await ae(), await rowById(6));
  say('logs', await newLogs());
  // ソート状態を API で
  await page.evaluate(() => window.__rh3.gridRef.current.applyState({ sort: [{ columnKey: 'amount', direction: 'desc' }] }));
  await page.waitForTimeout(500);
  say('after applyState sort (if still editing)', await strip(), 'focus', await ae());
  say('logs', await newLogs());
  await page.evaluate(() => window.__rh3.gridRef.current.applyState({ sort: [] })); await page.waitForTimeout(300);

  say('=== M: 編集中に API で絞り込み(編集中の行が外れる・検査は通る)');
  await goto(7, 4);
  await page.keyboard.press('F2'); await selAll(); await page.keyboard.type('絞り込みで外れる');
  await page.evaluate(() => window.__rh3.gridRef.current.applyState({ globalFilter: '旅費' }));
  await page.waitForTimeout(600);
  say('after filter', await strip(), 'row id8', await rowById(8));
  say('logs', await newLogs());
  await page.evaluate(() => window.__rh3.gridRef.current.applyState({ globalFilter: '' })); await page.waitForTimeout(400);

  say('=== M2: 絞り込みで外れる・検査が通らない');
  await goto(8, 4);
  await page.keyboard.press('F2'); await selAll(); await page.keyboard.press('Backspace');
  await page.evaluate(() => window.__rh3.gridRef.current.applyState({ globalFilter: '旅費' }));
  await page.waitForTimeout(600);
  say('after filter', await strip(), 'row id9', await rowById(9));
  say('notice', await page.evaluate(() => [...document.querySelectorAll('[class*=notice]')].map((n) => n.className + ':' + n.innerText).join(' | ')));
  say('logs', await newLogs());
  await page.screenshot({ path: '/tmp/dogfood-rh/RH3/shots/rowedit-filter-discard.png' });
  await page.evaluate(() => window.__rh3.gridRef.current.applyState({ globalFilter: '' })); await page.waitForTimeout(400);

  say('=== N: 編集中の行を外から消す');
  await goto(10, 4);
  await page.keyboard.press('F2'); await selAll(); await page.keyboard.type('消される行');
  await page.evaluate(() => window.__rh3.externalRemove(11)); await page.waitForTimeout(400);
  say('after remove', await strip(), 'id11', await rowById(11), 'focus', await ae());
  say('logs', await newLogs());

  say('=== O: 編集中に外から上に行を足す → 付いていく');
  await goto(12, 4);
  await page.keyboard.press('F2'); await selAll(); await page.keyboard.type('上に行が増えた');
  const s0 = await strip();
  await page.evaluate(() => window.__rh3.externalInsertTop()); await page.waitForTimeout(400);
  say('before', s0, 'after insert', await strip(), 'focus', await ae());
  await page.keyboard.press('Enter'); await page.waitForTimeout(300);
  say('saved', await rowById(13));
  say('logs', await newLogs());

  say('=== P: 見える範囲の下端の行 → 帯は上へ');
  const lastVisible = await page.evaluate(() => { const sc = document.querySelector('.ssg-scroll-container').getBoundingClientRect(); const rows = [...document.querySelectorAll('.ssg-body-row[data-pane=center]')].filter((r) => r.getBoundingClientRect().bottom <= sc.bottom - 2); return Number(rows[rows.length - 1].getAttribute('data-row-index')); });
  await goto(lastVisible, 4);
  await page.keyboard.press('F2'); await page.waitForTimeout(250);
  say('last visible', lastVisible, await strip());
  await page.screenshot({ path: '/tmp/dogfood-rh/RH3/shots/rowedit-bottom.png' });
  // ホイールでスクロールすると帯はどうなるか
  await page.mouse.move(600, 500);
  await page.mouse.wheel(0, 300); await page.waitForTimeout(400);
  say('after wheel +300', await strip(), 'focus', await ae());
  await page.mouse.wheel(0, 3000); await page.waitForTimeout(400);
  say('after wheel +3000 (row out of view)', await strip(), 'focus', await ae());
  await page.screenshot({ path: '/tmp/dogfood-rh/RH3/shots/rowedit-scrolled-away.png' });
  await page.keyboard.type('X'); await page.waitForTimeout(200);
  say('typed X while away', await ae(), await strip());
  await page.keyboard.press('Enter'); await page.waitForTimeout(400);
  say('after Enter', await strip(), await page.evaluate(() => JSON.stringify(window.__rh3.gridRef.current.getActiveCell())));
  say('logs', await newLogs());

  console.log('console', consoleMsgs.filter((m) => !/vite|DevTools/.test(m.text)));
  await browser.close();
})();
