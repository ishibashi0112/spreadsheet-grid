const { open } = require('./lib.cjs');
const Q = process.env.Q || 'rowEdit=1&n=1000';
(async () => {
  const { browser, page, consoleMsgs } = await open(Q, { reducedMotion: 'reduce' });
  const say = (...a) => console.log(a.map((x) => (typeof x === 'string' ? x : JSON.stringify(x))).join(' '));
  const ae = () => page.evaluate(() => { const a = document.activeElement; return `${a.tagName}${a.type ? '[' + a.type + ']' : ''} ${a.getAttribute('aria-label') || a.className.slice(0, 30)} val=${(a.value ?? '').toString().slice(0, 40)}`; });
  const rowById = (id) => page.evaluate((id) => { const rs = window.__rh3.getRows(); const i = rs.findIndex((r) => r.id === id); const r = rs[i]; return r && { i, id: r.id, memo: r.memo, amount: r.amount }; }, id);
  const strip = () => page.evaluate(() => { const s = document.querySelector('.ssg-row-edit-strip'); if (!s) return null; const r = s.getBoundingClientRect(); const er = [...document.querySelectorAll('.ssg-body-row--row-editing[data-pane=center]')].map((e) => { const b = e.getBoundingClientRect(); return e.getAttribute('data-row-key') + '/aria' + e.getAttribute('aria-rowindex') + '@' + Math.round(b.top) + '-' + Math.round(b.bottom); }); return { text: s.innerText.replace(/\n/g, ' | '), y: Math.round(r.top) + '-' + Math.round(r.bottom), vis: getComputedStyle(s).visibility, editRow: er }; });
  let mark = 0;
  const newLogs = async () => { const l = await page.evaluate((m) => window.__rh3.log.slice(m), mark); mark += l.length; return l.map((x) => x.kind + ' ' + JSON.stringify(x.detail).slice(0, 150)); };
  const goto = async (r, c) => { await page.evaluate(([r, c]) => { const g = window.__rh3.gridRef.current; g.setActiveCell({ row: r, col: c }, { scrollIntoView: true }); g.focus(); }, [r, c]); await page.waitForTimeout(150); };
  const selAll = () => page.keyboard.press('Control+a');
  const notice = () => page.evaluate(() => [...document.querySelectorAll('.ssg-root *')].filter((n) => /案内|notice/i.test(n.className) && n.innerText).map((n) => n.innerText).join(' | ') || [...document.querySelectorAll('[role=status],[role=alert]')].map((n) => n.innerText).filter(Boolean).join(' | '));
  const g = (fn, arg) => page.evaluate(fn, arg);
  await newLogs();

  say('=== L2: 編集中に applyState で並べ替え(金額の降順)');
  await goto(5, 4);
  await page.keyboard.press('F2'); await selAll(); await page.keyboard.type('並べ替えの間');
  say('before', await strip());
  await g(() => window.__rh3.gridRef.current.applyState({ sort: [{ columnKey: 'amount', direction: 'desc' }] }));
  await page.waitForTimeout(600);
  say('after sort', await strip(), 'focus', await ae(), 'active', await g(() => JSON.stringify(window.__rh3.gridRef.current.getActiveCell())));
  await page.screenshot({ path: '/tmp/dogfood-rh/RH3/shots/rowedit-after-sort.png' });
  await page.keyboard.press('Enter'); await page.waitForTimeout(300);
  say('saved', await rowById(6));
  say('logs', await newLogs());
  await g(() => window.__rh3.gridRef.current.applyState({ sort: [] })); await page.waitForTimeout(400);

  say('=== M3: 絞り込み(filters.globalText)で外れる・検査は通る');
  await goto(7, 4);
  await page.keyboard.press('F2'); await selAll(); await page.keyboard.type('絞り込みで外れる');
  await g(() => window.__rh3.gridRef.current.applyState({ filters: { globalText: '旅費' } }));
  await page.waitForTimeout(800);
  say('after filter', await strip(), 'row id8', await rowById(8), 'focus', await ae(), 'notice', await notice());
  say('logs', await newLogs());
  await g(() => window.__rh3.gridRef.current.applyState({ filters: { globalText: '' } })); await page.waitForTimeout(500);

  say('=== M4: 絞り込みで外れる・検査が通らない');
  await goto(8, 4);
  await page.keyboard.press('F2'); await selAll(); await page.keyboard.press('Backspace');
  await page.keyboard.press('Tab'); await page.waitForTimeout(100);
  await g(() => window.__rh3.gridRef.current.applyState({ filters: { globalText: '旅費' } }));
  await page.waitForTimeout(300);
  say('after filter', await strip(), 'row id9', await rowById(9), 'focus', await ae(), 'notice', await notice());
  await page.screenshot({ path: '/tmp/dogfood-rh/RH3/shots/rowedit-filter-discard.png' });
  say('logs', await newLogs());
  await page.waitForTimeout(1500);
  say('notice after 1.8s', await notice());
  await g(() => window.__rh3.gridRef.current.applyState({ filters: { globalText: '' } })); await page.waitForTimeout(500);

  say('=== N2: 編集中の行を外から消す(検査は通る)');
  await goto(10, 4);
  await page.keyboard.press('F2'); await selAll(); await page.keyboard.type('消される行');
  const k = await g(() => window.__rh3.getRows()[10].id);
  await g((id) => window.__rh3.externalRemove(id), k); await page.waitForTimeout(500);
  say('removed id', k, 'after remove', await strip(), 'focus', await ae(), 'notice', await notice(), 'rowsLen', await g(() => window.__rh3.getRows().length), 'row', await rowById(k));
  say('logs', await newLogs());

  say('=== Q: 編集中に editMode を cell に戻す');
  await goto(12, 4);
  await page.keyboard.press('F2'); await selAll(); await page.keyboard.type('モード切り替え');
  await page.keyboard.press('Tab'); await page.waitForTimeout(100);
  await g(() => window.__rh3.setOpts({ rowEdit: false })); await page.waitForTimeout(500);
  const k12 = await g(() => window.__rh3.getRows()[12].id);
  say('after switch', await strip(), 'focus', await ae(), 'row', await rowById(k12));
  say('logs', await newLogs());
  await g(() => window.__rh3.setOpts({ rowEdit: true })); await page.waitForTimeout(500);

  say('=== P2: 一番下に見えている行(帯が入らない)');
  const lastVisible = await page.evaluate(() => { const sc = document.querySelector('.ssg-scroll-container'); const scr = sc.getBoundingClientRect(); const bottom = scr.top + sc.clientHeight; const rows = [...document.querySelectorAll('.ssg-body-row[data-pane=center]')].filter((r) => r.getBoundingClientRect().top < bottom - 10 && r.getBoundingClientRect().bottom <= bottom + 1); return { idx: Number(rows[rows.length - 1].getAttribute('data-row-index')), bottom }; });
  await goto(lastVisible.idx, 4);
  await page.keyboard.press('F2'); await page.waitForTimeout(250);
  say('last visible', lastVisible, await strip());
  await page.screenshot({ path: '/tmp/dogfood-rh/RH3/shots/rowedit-bottom.png' });
  await page.keyboard.press('Escape');

  console.log('console', consoleMsgs.filter((m) => !/vite|DevTools/.test(m.text)));
  await browser.close();
})();
