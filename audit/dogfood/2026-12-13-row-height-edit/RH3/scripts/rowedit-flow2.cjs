const { open } = require('./lib.cjs');
const Q = process.env.Q || 'rowEdit=1&n=1000';
(async () => {
  const { browser, page, consoleMsgs } = await open(Q, { reducedMotion: 'reduce' });
  const say = (...a) => console.log(a.map((x) => (typeof x === 'string' ? x : JSON.stringify(x))).join(' '));
  const ae = () => page.evaluate(() => { const a = document.activeElement; return `${a.tagName}${a.type ? '[' + a.type + ']' : ''} ${a.getAttribute('data-ssg-row-edit-button') || ''} ${a.getAttribute('aria-label') || a.className.slice(0, 30)} txt=${(a.innerText || '').slice(0, 30).replace(/\n/g, ' ')} val=${(a.value ?? '').toString().slice(0, 40)}`; });
  const row = (i) => page.evaluate((i) => { const r = window.__rh3.getRows()[i]; return r && { id: r.id, date: r.date, dept: r.dept, account: r.account, memo: r.memo, amount: r.amount, staff: r.staff, status: r.status }; }, i);
  const strip = () => page.evaluate(() => { const s = document.querySelector('.ssg-row-edit-strip'); if (!s) return null; const r = s.getBoundingClientRect(); return { text: s.innerText.replace(/\n/g, ' | '), y: Math.round(r.top) + '-' + Math.round(r.bottom), err: [...document.querySelectorAll('.ssg-body-cell--row-edit-error')].map((c) => c.getAttribute('data-ssg-col-key') + ':' + c.getAttribute('aria-invalid')) }; });
  let mark = 0;
  const newLogs = async () => { const l = await page.evaluate((m) => window.__rh3.log.slice(m), mark); mark += l.length; return l.map((x) => x.kind + ' ' + JSON.stringify(x.detail).slice(0, 160)); };
  const active = () => page.evaluate(() => JSON.stringify(window.__rh3.gridRef.current.getActiveCell()));
  const goto = async (r, c) => { await page.evaluate(([r, c]) => { const g = window.__rh3.gridRef.current; g.setActiveCell({ row: r, col: c }, { scrollIntoView: true }); g.focus(); }, [r, c]); await page.waitForTimeout(150); };
  const selAll = () => page.keyboard.press('Control+a');
  await newLogs();

  say('=== C2: 打ち始め(ASCII)で始めて Esc');
  await goto(3, 4);
  const b3 = await row(3);
  await page.keyboard.type('abc'); await page.waitForTimeout(150);
  say('focus', await ae(), 'strip', (await strip())?.text);
  await page.keyboard.press('Tab'); await selAll(); await page.keyboard.type('999');
  await page.keyboard.press('Escape'); await page.waitForTimeout(300);
  say('after Esc', JSON.stringify(await row(3)) === JSON.stringify(b3) ? 'unchanged' : await row(3), 'strip', await strip(), 'focus', await ae(), 'active', await active());
  say('logs', await newLogs());

  say('=== E2: 行全体のエラー(日付を未来に。日付の欄でキー入力)');
  await goto(5, 1);
  await page.keyboard.press('F2'); await page.waitForTimeout(150);
  say('focus', await ae());
  // 日付の input[type=date] は ArrowUp で年を変えられる。年の部分へ移って 2099 を打つ
  await page.keyboard.type('01012099'); await page.waitForTimeout(150);
  say('typed date ->', await ae());
  await page.keyboard.press('Enter'); await page.waitForTimeout(300);
  say('after Enter', await row(5), 'strip', await strip(), 'focus', await ae());
  say('logs', await newLogs());
  // メッセージのボタンへ Tab で行けるか
  const stops = [];
  for (let i = 0; i < 11; i++) { await page.keyboard.press('Tab'); await page.waitForTimeout(80); stops.push(await ae()); }
  say('Tab stops with whole-row error:\n  ' + stops.join('\n  '));
  // 取消ボタンへ Shift+Tab で戻って Enter
  await page.keyboard.press('Escape'); await page.waitForTimeout(250);
  say('after Esc', await strip(), await row(5));
  say('logs', await newLogs());

  say('=== E3: 欄のエラーのメッセージへキーボードで行けるか');
  await goto(12, 4);
  await page.keyboard.press('F2'); await selAll(); await page.keyboard.press('Backspace');
  await page.keyboard.press('Enter'); await page.waitForTimeout(250);
  say('strip', await strip(), 'focus', await ae());
  const st2 = [];
  for (let i = 0; i < 9; i++) { await page.keyboard.press('Shift+Tab'); await page.waitForTimeout(80); st2.push(await ae()); }
  say('Shift+Tab stops with field error:\n  ' + st2.join('\n  '));
  await page.keyboard.press('Escape'); await page.waitForTimeout(250);
  say('logs', await newLogs());

  say('=== G2: 数値の欄で ↓(行の編集)');
  await goto(13, 5);
  const r13 = await row(13);
  await page.keyboard.press('F2'); await page.waitForTimeout(150);
  await page.keyboard.press('ArrowDown'); await page.waitForTimeout(150);
  await page.keyboard.press('ArrowDown'); await page.waitForTimeout(150);
  say('number after 2x ArrowDown', await ae(), (await strip())?.text, 'active', await active());
  await page.keyboard.press('ArrowUp'); await page.waitForTimeout(150);
  say('number after ArrowUp', await ae());
  await page.keyboard.press('Enter'); await page.waitForTimeout(300);
  say('after Enter', await row(13), 'was', r13.amount);
  say('logs', await newLogs());
  // 帯のボタンにフォーカスがあるときの ↓
  await goto(14, 7);
  await page.keyboard.press('F2'); await page.keyboard.press('Tab'); await page.waitForTimeout(100);
  say('focus on', await ae());
  await page.keyboard.press('ArrowDown'); await page.waitForTimeout(250);
  say('after ArrowDown on save button', await ae(), (await strip())?.text, 'active', await active());
  say('logs', await newLogs());
  await page.keyboard.press('Escape'); await page.waitForTimeout(200);
  say('logs', await newLogs());

  say('=== H2: IME(変換の確定を keyCode 229 の Enter で)');
  await goto(9, 4);
  const cdp = await page.context().newCDPSession(page);
  await page.keyboard.press('F2'); await page.keyboard.press('Control+End');
  await cdp.send('Input.imeSetComposition', { text: 'へんかん', selectionStart: 4, selectionEnd: 4 });
  await cdp.send('Input.dispatchKeyEvent', { type: 'rawKeyDown', key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 229, nativeVirtualKeyCode: 229 });
  await cdp.send('Input.insertText', { text: '変換' });
  await cdp.send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13 });
  await page.waitForTimeout(200);
  say('after commit', await ae(), (await strip())?.text);
  await page.keyboard.press('Enter'); await page.waitForTimeout(300);
  say('after Enter', JSON.stringify((await row(9)).memo).slice(-30), (await strip())?.text);
  say('logs', await newLogs());

  say('=== H3: IME で打ち始め(行の編集の始まり)');
  await goto(15, 4);
  await cdp.send('Input.imeSetComposition', { text: 'て', selectionStart: 1, selectionEnd: 1 });
  await page.waitForTimeout(150);
  say('composition on grid ->', await ae(), (await strip())?.text);
  await cdp.send('Input.insertText', { text: '手' });
  await page.waitForTimeout(250);
  say('after insertText ->', await ae(), (await strip())?.text);
  await page.keyboard.press('Escape'); await page.waitForTimeout(200);
  say('logs', await newLogs());

  console.log('console', consoleMsgs.filter((m) => !/vite|DevTools/.test(m.text)));
  await browser.close();
})();
