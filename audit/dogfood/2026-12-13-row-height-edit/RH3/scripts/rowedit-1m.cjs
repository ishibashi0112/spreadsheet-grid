const { open } = require('./lib.cjs');
const Q = process.env.Q || 'rowEdit=1';
(async () => {
  const { browser, page, consoleMsgs } = await open(Q, { reducedMotion: 'reduce' });
  const say = (...a) => console.log(a.map((x) => (typeof x === 'string' ? x : JSON.stringify(x))).join(' '));
  const ae = () => page.evaluate(() => { const a = document.activeElement; return `${a.tagName}${a.type ? '[' + a.type + ']' : ''} ${a.getAttribute('aria-label') || a.className.slice(0, 30)} val=${(a.value ?? '').toString().slice(0, 40)}`; });
  const strip = () => page.evaluate(() => { const s = document.querySelector('.ssg-row-edit-strip'); if (!s) return null; const r = s.getBoundingClientRect(); const er = [...document.querySelectorAll('.ssg-body-row--row-editing[data-pane=center]')].map((e) => { const b = e.getBoundingClientRect(); return e.getAttribute('data-row-key') + '/aria' + e.getAttribute('aria-rowindex') + '@' + Math.round(b.top) + '-' + Math.round(b.bottom) + ' h' + Math.round(b.height); }); const ed = document.activeElement.getBoundingClientRect(); return { text: s.innerText.replace(/\n/g, ' | '), y: Math.round(r.top) + '-' + Math.round(r.bottom), vis: getComputedStyle(s).visibility, editRow: er, editor: Math.round(ed.top) + '-' + Math.round(ed.bottom) }; });
  let mark = 0;
  const newLogs = async () => { const l = await page.evaluate((m) => window.__rh3.log.slice(m), mark); mark += l.length; return l.map((x) => x.kind + ' ' + JSON.stringify(x.detail).slice(0, 150)); };
  const selAll = () => page.keyboard.press('Control+a');
  const g = (fn, arg) => page.evaluate(fn, arg);
  await newLogs();
  await g(() => window.__rh3.gridRef.current.focus());
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('Control+End'); await page.waitForTimeout(500);
  await page.keyboard.press('Home'); await page.keyboard.press('ArrowRight'); await page.keyboard.press('ArrowRight'); await page.keyboard.press('ArrowRight'); await page.keyboard.press('ArrowRight');
  await page.waitForTimeout(200);
  say('active', await g(() => JSON.stringify(window.__rh3.gridRef.current.getActiveCell())));
  await page.keyboard.press('F2'); await page.waitForTimeout(300);
  say('last row editing', await strip(), await ae(), 'expected h', await g(() => window.__rh3.heightOf(999999)));
  await page.screenshot({ path: '/tmp/dogfood-rh/RH3/shots/rowedit-1m-last.png' });
  await selAll(); await page.keyboard.type('最後の行を直した'); await page.waitForTimeout(200);
  say('after typing (height fn depends on memo length)', await strip());
  await page.keyboard.press('Tab'); await selAll(); await page.keyboard.type('11');
  await page.keyboard.press('Enter'); await page.waitForTimeout(600);
  say('after save', await strip(), 'row', await g(() => { const r = window.__rh3.getRows()[999999]; return { memo: r.memo, amount: r.amount }; }), 'active', await g(() => JSON.stringify(window.__rh3.gridRef.current.getActiveCell())));
  say('logs', await newLogs());

  // 真ん中: 500000 を編集し、遠くへスクロールして戻る
  await g(() => { const gr = window.__rh3.gridRef.current; gr.setActiveCell({ row: 500000, col: 4 }, { scrollIntoView: true }); gr.focus(); });
  await page.waitForTimeout(400);
  await page.keyboard.press('F2'); await page.waitForTimeout(250);
  await selAll(); await page.keyboard.type('真ん中の行');
  say('mid editing', await strip());
  const st0 = await g(() => document.querySelector('.ssg-scroll-container').scrollTop);
  await page.mouse.move(600, 500);
  for (let i = 0; i < 5; i++) { await page.mouse.wheel(0, 2000); await page.waitForTimeout(150); }
  say('scrolled away', await strip(), 'scrollTop', st0, '->', await g(() => document.querySelector('.ssg-scroll-container').scrollTop));
  for (let i = 0; i < 5; i++) { await page.mouse.wheel(0, -2000); await page.waitForTimeout(150); }
  await page.waitForTimeout(300);
  say('scrolled back', await strip(), 'scrollTop', await g(() => document.querySelector('.ssg-scroll-container').scrollTop));
  // スクロールバーのつまみを末尾まで引いて行を見えなくし、保存ボタン(帯)の代わりに Enter
  await page.keyboard.press('Tab'); await selAll(); await page.keyboard.type('5');
  await page.keyboard.press('Enter'); await page.waitForTimeout(500);
  say('after save', await strip(), 'row', await g(() => { const r = window.__rh3.getRows()[500000]; return { memo: r.memo, amount: r.amount }; }));
  say('logs', await newLogs());

  // 高さの関数: 摘要を長くして保存すると行の高さが変わる → 下の行の位置
  await g(() => { const gr = window.__rh3.gridRef.current; gr.setActiveCell({ row: 500010, col: 4 }, { scrollIntoView: true }); gr.focus(); });
  await page.waitForTimeout(300);
  const pos0 = await g(() => [...document.querySelectorAll('.ssg-body-row[data-pane=center]')].filter((r) => [500010, 500011, 500012].includes(Number(r.getAttribute('data-row-index')))).map((r) => r.getAttribute('data-row-index') + ':' + Math.round(r.getBoundingClientRect().top) + '-' + Math.round(r.getBoundingClientRect().bottom)));
  await page.keyboard.press('F2'); await selAll(); await page.keyboard.type('とても長い摘要にして行の高さを変える。高さの関数は摘要の文字の数で決まるので、六十文字を超えると百二十ピクセルになるはずです。さらに足す。');
  const pos1 = await g(() => [...document.querySelectorAll('.ssg-body-row[data-pane=center]')].filter((r) => [500010, 500011, 500012].includes(Number(r.getAttribute('data-row-index')))).map((r) => r.getAttribute('data-row-index') + ':' + Math.round(r.getBoundingClientRect().top) + '-' + Math.round(r.getBoundingClientRect().bottom)));
  await page.keyboard.press('Enter'); await page.waitForTimeout(800);
  const pos2 = await g(() => [...document.querySelectorAll('.ssg-body-row[data-pane=center]')].filter((r) => [500010, 500011, 500012].includes(Number(r.getAttribute('data-row-index')))).map((r) => r.getAttribute('data-row-index') + ':' + Math.round(r.getBoundingClientRect().top) + '-' + Math.round(r.getBoundingClientRect().bottom)));
  say('positions before/during/after save', pos0, pos1, pos2, 'expected h now', await g(() => window.__rh3.heightOf(500010)));
  say('logs', await newLogs());
  console.log('console', consoleMsgs.filter((m) => !/vite|DevTools/.test(m.text)));
  await browser.close();
})();
