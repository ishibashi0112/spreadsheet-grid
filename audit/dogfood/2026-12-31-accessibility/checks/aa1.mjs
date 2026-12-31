import { open } from './lib.mjs';
const mod = 'Control';
const STATUS_RE = /販売中|入荷待ち|販売終了/;
const t = await open(process.env.URL ?? 'http://127.0.0.1:7411/');
const { page, press, type, say, live, ok, wait, axe } = t;
const row = (id) => page.evaluate((k) => window.rows.find((r) => r.id === k), id);
const order = (n) => page.evaluate((k) => window.rows.slice(0, k).map((r) => r.id).join(), n);
const heads = () => page.evaluate(() => [...document.querySelectorAll('[role="columnheader"]')].map((h) => [Number(h.getAttribute('aria-colindex')), h.getAttribute('aria-label') ?? h.textContent.trim()]).sort((a, b) => a[0] - b[0]).map((x) => x[1]).join('|'));
const logged = {};
const log = async (label) => { logged[label] = await live(); return logged[label]; };

await axe('開いた直後');
// 1. Tab だけで表へ入る。
let stops = [];
for (let i = 0; i < 8; i += 1) { await press('Tab'); const s = await say(); stops.push(`${s.role}:${s.name}`); if (['gridcell', 'grid', 'treegrid', 'group'].includes(s.role) && s.inGrid) break; }
ok('Tab で表へ入ると、表の名前が読まれる', /:在庫の一覧$/.test(stops.at(-1)), stops);
await press('ArrowDown');
let s = await say();
ok('最初のセルが読める', s.role === 'gridcell' && s.name !== '', s);
await press(`${mod}+Home`);
// 2. 検索バーで品番を探す。
await press(`${mod}+f`); await wait(200);
s = await say(); ok('検索バーへフォーカス', s.role === 'textbox' || s.role === 'searchbox', s);
await type('P-0042'); await press('Enter'); await wait(300);
ok('件数が読まれる', (await log('find')).some((x) => /1/.test(x)), logged.find);
await press('Escape'); await wait(150);
s = await say(); ok('Esc で見つけたセルへ', /P-0042/.test(s.name + s.text), s);
// 3. 在庫数を直す(検査に通らない値 → 直し方が分かる → 通る値)。
await press('ArrowRight', 'ArrowRight');
s = await say(); ok('右へ 2 つで在庫数', Number(s.col) === 5 || /^\d/.test(s.text), s);
await press('Enter'); await wait(80);
s = await say(); ok('編集の欄の名前に列の名前', /在庫数/.test(s.name), s);
await press(`${mod}+a`); await type('-3'); await press('Enter'); await wait(200);
await press('ArrowUp'); s = await say();
ok('通らない値の理由が読まれる', (s.description + s.name).length > 3 && (s.invalid === 'true' || s.invalid === true), s);
await press('Shift+F2'); await wait(150);
const tip = await page.evaluate(() => document.querySelector('.ssg-tooltip--visible')?.textContent ?? null);
ok('Shift+F2 で理由と変更前の値が画面にも出る', tip !== null && /0/.test(tip), tip);
await press('Escape', 'Enter'); await press(`${mod}+a`); await type('40'); await press('Enter'); await wait(150);
ok('直した値が入る', (await row(42)).qty === 40, await row(42));
// 4. 選択のエディタ。
await press('ArrowUp', 'ArrowRight', 'Enter'); await wait(150);
s = await say(); ok('選択の一覧の候補が読まれる', s.role === 'option' && s.name !== '', s);
await press('ArrowDown'); const picked = (await say()).name; await press('Enter'); await wait(150);
ok('選んだ値が入る', (await row(42)).status === picked, { picked, row: await row(42) });
// 5. カレンダー。
await press('ArrowUp'); s = await say(); if (!/^20/.test(s.text)) await press('ArrowRight'); await press('Enter'); await wait(250);
s = await say(); await press('ArrowDown'); await wait(80); const day = await say();
ok('カレンダーで動いた日が欄の値で読まれる', /^20\d\d/.test(day.value ?? '') && day.value !== s.value, { s, day, live: logged.cal });
await press('Escape', 'Escape'); await wait(80);
s = await say(); ok('Esc で表へ戻る', s.role === 'gridcell', s);
// 6. 埋める: 在庫数の 2 つ + 空にした 3 つ。
await press(`${mod}+Home`, 'ArrowRight', 'ArrowRight');
s = await say(); while (!/在庫数/.test(await page.evaluate((c) => document.querySelector(`[role="columnheader"][aria-colindex="${c}"]`)?.textContent ?? '', s.col))) { await press('ArrowRight'); s = await say(); }
for (const v of ['10', '20']) { await type(v); await press('Enter'); }
await press('Shift+ArrowDown', 'Shift+ArrowDown', 'Delete'); await wait(100);
await press('ArrowUp', 'ArrowUp'); s = await say();
const at = Number(s.row);
while (Number((await say()).row) > 2 && !/^10$/.test((await say()).text.trim())) await press('ArrowUp');
await press('Shift+ArrowDown', 'Shift+ArrowDown', 'Shift+ArrowDown', 'Shift+ArrowDown', 'Shift+F10'); await wait(200);
s = await say(); ok('メニューの最初の項目へ', s.role === 'menuitem', { s, at });
const items = await page.evaluate(() => [...document.querySelectorAll('[role="menuitem"]')].map((m) => `${m.textContent}${m.getAttribute('aria-disabled') === 'true' || m.disabled ? '(不可)' : ''}`));
ok('メニューに「連続データで埋める」', items.some((x) => /連続データで埋める/.test(x)), items);
for (let i = 0; i < 25 && !/連続データで埋める/.test((await say()).name); i += 1) await press('ArrowDown');
await press('Enter'); await wait(200);
ok('30・40・50 が入る', (await page.evaluate(() => window.rows.slice(0, 5).map((r) => r.qty).join())) === '10,20,30,40,50', await page.evaluate(() => window.rows.slice(0, 5).map((r) => r.qty)));
ok('埋めた結果が読まれる', (await log('fill')).length > 0, logged.fill);
// 7. 行を 2 つ下へ。
await press(`${mod}+Home`); const before = await order(4);
await press('Alt+Shift+ArrowDown', 'Alt+Shift+ArrowDown'); await wait(250);
ok('行が 2 つ下へ動く', (await order(4)) === '2,3,1,4', { before, after: await order(4) });
ok('動かした先が読まれる', (await log('row')).some((x) => /3/.test(x)), logged.row);
// 8. 列を動かして幅を変える。
await press('ArrowRight', 'ArrowRight'); const h0 = await heads();
await press('Alt+Shift+ArrowRight'); await wait(250); const h1 = await heads();
ok('列が右へ動く', h0 !== h1, { h0, h1 });
ok('列の移動が読まれる', (await log('col')).some((x) => /列目/.test(x)), logged.col);
await press('Alt+ArrowDown'); await wait(200);
for (let i = 0; i < 25 && !/幅…/.test((await say()).name); i += 1) await press('ArrowDown');
await press('Enter'); await wait(200); s = await say();
ok('幅の欄にフォーカス', /spinbutton|textbox/.test(s.role) && /幅/.test(s.name), s);
await press(`${mod}+a`); await type('260'); await press('Enter'); await wait(150);
ok('幅が 260px', await page.evaluate(() => [...document.querySelectorAll('[role="columnheader"]')].some((h) => Math.round(h.getBoundingClientRect().width) === 260)));
s = await say(); ok('閉じるとセルへ戻る', s.role === 'gridcell', s);
// 9. 列フィルター: 状態 = 入荷待ち。
await press(`${mod}+Home`); for (let i = 0; i < 8; i += 1) { s = await say(); if (STATUS_RE.test(s.name + s.text)) break; await press('ArrowRight'); }
await press('Alt+ArrowDown'); await wait(200);
for (let i = 0; i < 25 && !/フィルター|絞り込/.test((await say()).name); i += 1) await press('ArrowDown');
await press('Enter'); await wait(400); s = await say();
ok('フィルターの画面の中へフォーカス', s.tag !== 'BODY' && s.role !== 'gridcell', s);
const path = [];
for (let i = 0; i < 20; i += 1) { s = await say(); path.push(`${s.role}:${s.name}`); if (s.role === 'checkbox' && /販売中/.test(s.name)) { await press('Space'); } if (/適用/.test(s.name)) break; await press('Tab'); }
ok('フィルターの欄にすべて名前', path.every((x) => !/:$/.test(x)), path);
if (/適用/.test((await say()).name)) await press('Enter'); await wait(500);
if ((await say()).role !== 'gridcell') await press('Escape'); await wait(700);
ok('絞り込んだ件数が読まれる', (await log('filter')).some((x) => /行のうち/.test(x)), logged.filter);
s = await say(); ok('表へ戻る', s.role === 'gridcell', s);
// 10. 行をまとめて選んで発注。
await press(`${mod}+Home`, 'Shift+Space', 'Shift+ArrowDown', 'Shift+Space', 'Space'); await wait(200);
ok('選んだ行の数が読まれる', (await log('check')).some((x) => /2/.test(x)), logged.check);
for (let i = 0; i < 12; i += 1) { await press('Tab'); s = await say(); if (/発注/.test(s.name) && s.role === 'button' && !s.inGrid) break; }
ok('Tab で表の外のボタンへ', /選んだ品を発注/.test(s.name), s);
await press('Enter'); await wait(150);
ok('2 件を発注', (await page.evaluate(() => window.ordered.length)) === 2, await page.evaluate(() => window.ordered));
ok('発注がアプリの知らせで読まれる', (await log('order')).some((x) => /発注/.test(x)), logged.order);
await axe('操作の後');
// 11. ダイアログの中の表。
// 発注ボタンは tabIndex={-1} なので、Shift+Tab 1 回で表へ戻れる(付けないと、見えている行のボタンに 1 つずつ止まる)。
await press('Shift+Tab'); s = await say(); ok('Shift+Tab 1 回で表へ戻れる', s.inGrid && s.role !== 'button', s);
await press(`${mod}+Home`); for (let i = 0; i < 12; i += 1) { await press('Shift+Tab'); s = await say(); if (/別の画面/.test(s.name)) break; }
ok('Shift+Tab で表の前のボタンへ', /別の画面/.test(s.name), s);
await press('Enter'); await wait(500);
for (let i = 0; i < 12; i += 1) { s = await say(); if (s.inGrid && ['gridcell', 'group'].includes(s.role)) break; await press('Tab'); }
ok('ダイアログの中の表へ', s.inGrid && s.name !== '', s);
await press(`${mod}+Home`, 'Alt+ArrowDown'); await wait(200); s = await say(); ok('中でも列メニュー', /menuitem/.test(s.role), s);
await axe('ダイアログと列メニュー');
await press('Escape'); await wait(100); ok('Esc はメニューだけ閉じる', await page.evaluate(() => !!document.querySelector('[role="dialog"]')));
await press('Escape'); await wait(400); s = await say(); ok('もう一度の Esc でダイアログを閉じ、開いたボタンへ', /別の画面/.test(s.name), s);
await t.end();