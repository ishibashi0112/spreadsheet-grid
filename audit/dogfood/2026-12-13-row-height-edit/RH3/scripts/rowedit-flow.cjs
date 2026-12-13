// 行の編集: 保存・取消・元に戻す・検査・IME・貼り付け・stopRowEdit
const { open } = require('./lib.cjs');
const Q = process.env.Q || 'rowEdit=1&n=1000';
(async () => {
  const { browser, page, consoleMsgs } = await open(Q, { reducedMotion: 'reduce' });
  const say = (...a) => console.log(a.map((x) => (typeof x === 'string' ? x : JSON.stringify(x))).join(' '));
  const ae = () => page.evaluate(() => { const a = document.activeElement; return `${a.tagName}${a.type ? '[' + a.type + ']' : ''} ${a.getAttribute('data-ssg-row-edit-button') || ''} ${a.getAttribute('aria-label') || a.className.slice(0, 30)} val=${(a.value ?? '').toString().slice(0, 40)}`; });
  const row = (i) => page.evaluate((i) => { const r = window.__rh3.getRows()[i]; return r && { id: r.id, date: r.date, dept: r.dept, account: r.account, memo: r.memo, amount: r.amount, staff: r.staff, status: r.status }; }, i);
  const strip = () => page.evaluate(() => { const s = document.querySelector('.ssg-row-edit-strip'); if (!s) return null; const r = s.getBoundingClientRect(); return { text: s.innerText.replace(/\n/g, ' | '), y: Math.round(r.top) + '-' + Math.round(r.bottom), err: [...document.querySelectorAll('.ssg-body-cell--row-edit-error')].map((c) => c.getAttribute('data-ssg-col-key') + ':' + c.getAttribute('aria-invalid')), msgs: [...s.querySelectorAll('button, [role=button], a')].map((b) => b.innerText.replace(/\n/g, ' ')) }; });
  let mark = 0;
  const newLogs = async () => { const l = await page.evaluate((m) => window.__rh3.log.slice(m), mark); mark += l.length; return l.map((x) => x.kind + ' ' + JSON.stringify(x.detail)); };
  const active = () => page.evaluate(() => JSON.stringify(window.__rh3.gridRef.current.getActiveCell()));
  const goto = async (r, c) => { await page.evaluate(([r, c]) => { const g = window.__rh3.gridRef.current; g.setActiveCell({ row: r, col: c }, { scrollIntoView: true }); g.focus(); }, [r, c]); await page.waitForTimeout(150); };
  const selAll = async () => { await page.keyboard.press('Control+a'); };
  await newLogs();

  say('=== A: 保存(Tab で回って 2 つの欄を直し、Enter)');
  await goto(1, 4);
  const b1 = await row(1); say('before', b1);
  await page.keyboard.press('F2'); await page.waitForTimeout(200);
  await selAll(); await page.keyboard.type('キーボードで直した摘要'); 
  await page.keyboard.press('Tab'); await page.waitForTimeout(100);
  say('focus', await ae());
  await selAll(); await page.keyboard.type('12345');
  say('rows[1] before save (should be unchanged)', await row(1));
  say('logs before save', await newLogs());
  say('cells show draft?', await page.evaluate(() => [...document.querySelectorAll('.ssg-body-row--row-editing [data-ssg-col-key]')].map((c) => c.getAttribute('data-ssg-col-key') + '=' + c.innerText.slice(0, 20)).join(' / ')));
  await page.keyboard.press('Enter'); await page.waitForTimeout(400);
  say('after Enter', await row(1), 'active', await active(), 'focus', await ae());
  say('logs', await newLogs());
  say('strip', await strip());

  say('=== B: 保存の後の Ctrl+Z');
  await page.keyboard.press('Control+z'); await page.waitForTimeout(300);
  say('after undo', await row(1));
  say('logs', await newLogs());
  await page.keyboard.press('Control+y'); await page.waitForTimeout(300);
  say('after redo', await row(1));
  say('logs', await newLogs());

  say('=== C: 打ち始めで始めて Esc で取消');
  await goto(3, 4);
  const b3 = await row(3);
  await page.keyboard.type('打ち始め');
  await page.waitForTimeout(150);
  say('focus', await ae(), 'strip', await strip());
  await page.keyboard.press('Tab'); await selAll(); await page.keyboard.type('999');
  await page.keyboard.press('Escape'); await page.waitForTimeout(300);
  say('after Esc', JSON.stringify(await row(3)) === JSON.stringify(b3) ? 'unchanged' : await row(3), 'strip', await strip(), 'focus', await ae());
  say('logs', await newLogs());

  say('=== D: 検査(摘要を空に・金額 0)');
  await goto(4, 4);
  await page.keyboard.press('F2'); await page.waitForTimeout(150);
  await selAll(); await page.keyboard.press('Backspace');
  await page.keyboard.press('Tab'); await selAll(); await page.keyboard.type('0');
  await page.keyboard.press('Enter'); await page.waitForTimeout(300);
  say('after Enter', await row(4));
  say('strip', await strip(), 'focus', await ae());
  say('logs', await newLogs());
  // メッセージのボタンをキーボードで押せるか: 保存ボタンまで Tab して前へ
  // 金額を直すとその欄の赤が消えるか
  await page.keyboard.press('Shift+Tab'); await page.waitForTimeout(100); say('Shift+Tab ->', await ae());
  await page.keyboard.press('Tab'); await page.waitForTimeout(100); say('Tab ->', await ae());
  await selAll(); await page.keyboard.type('500'); await page.waitForTimeout(200);
  say('after typing 500', await strip());
  await page.keyboard.press('Shift+Tab'); await page.keyboard.type('直した'); await page.waitForTimeout(200);
  say('after typing memo', await strip());
  await page.keyboard.press('Enter'); await page.waitForTimeout(300);
  say('after Enter', await row(4), await strip());
  say('logs', await newLogs());

  say('=== E: 行全体のエラー(未来の日付)を setCellValues で下書きへ');
  await goto(5, 4);
  await page.keyboard.press('F2'); await page.waitForTimeout(150);
  const r5 = await row(5);
  const res = await page.evaluate((id) => JSON.stringify(window.__rh3.gridRef.current.setCellValues([{ rowKey: id, columnKey: 'date', value: '2099-01-01' }])), r5.id);
  await page.waitForTimeout(200);
  say('setCellValues ->', res, 'row', await row(5), 'strip', await strip(), 'focus', await ae());
  await page.keyboard.press('Enter'); await page.waitForTimeout(300);
  say('after Enter', await row(5), 'strip', await strip(), 'focus', await ae());
  say('logs', await newLogs());
  // stopRowEdit (すべて保存ボタン) は false のはず
  const ok = await page.evaluate(() => window.__rh3.gridRef.current.stopRowEdit());
  say('stopRowEdit() ->', ok, await strip());
  const okc = await page.evaluate(() => window.__rh3.gridRef.current.stopRowEdit({ cancel: true }));
  await page.waitForTimeout(200);
  say('stopRowEdit({cancel}) ->', okc, 'row', await row(5), await strip());
  say('logs', await newLogs());

  say('=== F: 編集中の Ctrl+Z(欄の外 = 帯のボタンにフォーカス)');
  await goto(6, 5);
  const r6 = await row(6);
  await page.keyboard.press('F2'); await selAll(); await page.keyboard.type('777');
  await page.keyboard.press('Shift+Tab'); await selAll(); await page.keyboard.type('Ctrl+Zの前');
  await page.keyboard.press('Control+z'); await page.waitForTimeout(150);
  say('Ctrl+Z in editor ->', await ae(), await strip());
  await page.keyboard.press('Control+z'); await page.waitForTimeout(150);
  say('Ctrl+Z again ->', await ae(), await strip());
  await page.keyboard.press('Control+z'); await page.waitForTimeout(250);
  say('Ctrl+Z 3 ->', await ae(), await strip(), JSON.stringify(await row(6)) === JSON.stringify(r6) ? 'row unchanged' : await row(6));
  say('logs', await newLogs());

  say('=== G: ↓ で行を出る');
  await goto(7, 4);
  await page.keyboard.press('F2'); await page.keyboard.press('End'); await page.keyboard.type('↓で保存');
  await page.keyboard.press('ArrowDown'); await page.waitForTimeout(250);
  say('after ArrowDown in textarea', await ae(), await strip(), 'active', await active());
  await page.keyboard.press('Tab'); await page.waitForTimeout(100); // amount
  await page.keyboard.press('ArrowDown'); await page.waitForTimeout(250);
  say('after ArrowDown in number', await ae(), await strip(), 'active', await active());
  say('row7', await row(7));
  say('logs', await newLogs());
  await page.keyboard.press('Escape'); await page.waitForTimeout(200);

  say('=== H: IME の変換中の Enter');
  await goto(9, 4);
  const cdp = await page.context().newCDPSession(page);
  await page.keyboard.press('F2'); await page.keyboard.press('End');
  await cdp.send('Input.imeSetComposition', { text: 'へんかん', selectionStart: 4, selectionEnd: 4 });
  await page.keyboard.press('Enter'); // 変換中の Enter
  await page.waitForTimeout(150);
  say('Enter during composition ->', await ae(), (await strip())?.text);
  await cdp.send('Input.insertText', { text: '変換' });
  await page.waitForTimeout(150);
  say('after insertText', await ae(), (await strip())?.text);
  await page.keyboard.press('Enter'); await page.waitForTimeout(300);
  say('after Enter', await row(9), (await strip())?.text);
  say('logs', await newLogs());

  say('=== I: タブ区切りの貼り付け(日付の欄へ 1 行)');
  await goto(10, 1);
  const r10 = await row(10);
  await page.evaluate(() => navigator.clipboard.writeText('2020-03-03\t総務部\t旅費交通費\t貼り付けた摘要\t4321\t佐藤 一郎\t承認済'));
  await page.keyboard.press('F2'); await page.waitForTimeout(150);
  await page.keyboard.press('Control+v'); await page.waitForTimeout(300);
  say('after paste', await ae(), await strip());
  say('cells', await page.evaluate(() => [...document.querySelectorAll('.ssg-body-row--row-editing[data-pane]')].flatMap((r) => [...r.querySelectorAll('[data-ssg-col-key]')]).map((c) => c.getAttribute('data-ssg-col-key') + '=' + c.innerText.slice(0, 16)).join(' / ')));
  say('rows unchanged before save?', JSON.stringify(await row(10)) === JSON.stringify(r10));
  await page.keyboard.press('Enter'); await page.waitForTimeout(300);
  say('after Enter', await row(10), (await strip()));
  say('logs', await newLogs());

  await page.screenshot({ path: '/tmp/dogfood-rh/RH3/shots/rowedit-flow-end.png' });
  console.log('console', consoleMsgs.filter((m) => !/vite|DevTools/.test(m.text)));
  await browser.close();
})();
