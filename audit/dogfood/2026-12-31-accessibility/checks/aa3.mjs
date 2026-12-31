import { open } from './lib.mjs';
const mod = 'Control';
// 編集中の表の aria-required-children は、サイトの「分かっている制限」(axe が aria-owns で移した先を見ない)。
const EDITING = { rules: { 'aria-required-children': { enabled: false } } };
const t = await open(process.env.URL ?? 'http://127.0.0.1:7413/');
const { page, press, type, say, live, ok, wait, axe } = t;
const row = (id) => page.evaluate((k) => window.rows.find((r) => r.id === k), id);
const first = () => page.evaluate(() => window.rows[0]);
const until = async (re, key, max = 30) => { for (let i = 0; i < max; i += 1) { const s = await say(); if (re.test(s.name)) return s; await press(key); } return say(); };
// 描いた部品の大きさ(24px 四方より小さい押せる所)。
const small = (selector) => page.evaluate((q) => [...document.querySelectorAll(`${q} button, ${q} input`)].filter((el) => { const b = el.getBoundingClientRect(); return b.width > 0 && (b.width < 23.5 || b.height < 23.5); }).map((el) => `${el.getAttribute('aria-label') ?? el.textContent}:${Math.round(el.getBoundingClientRect().width)}x${Math.round(el.getBoundingClientRect().height)}`), selector);
await axe('開いた直後');
let s; for (let i = 0; i < 6; i += 1) { await press('Tab'); s = await say(); if (s.inGrid && s.role === 'group') break; }
ok('Tab で表の名前', s.inGrid && s.name === '会議室の予約', s);
await press('ArrowDown', `${mod}+Home`); s = await say();
ok('日付のセル', /2027-02-01/.test(s.name), s);
// 描いたカレンダー(キーはグリッド)。
await press('Enter'); await wait(300); s = await say();
ok('カレンダーの欄の名前', /日付/.test(s.name), s);
await axe('描いたカレンダー', EDITING); ok('カレンダーのボタンの大きさ', (await small('.cal')).length === 0, await small('.cal'));
for (let i = 0; i < 7; i += 1) await press('ArrowUp'); await wait(80); s = await say(); ok('↑ 7 回で 7 日後(欄の値で読まれる)', s.value === '2027-02-08', s);
const pressed = await page.evaluate(() => [...document.querySelectorAll('.cal [aria-pressed="true"]')].map((b) => b.getAttribute('aria-label')));
ok('描いた日のマスも選んだ印', pressed.length === 1 && /2月8日/.test(pressed[0]), pressed);
await press('Enter'); await wait(150); ok('日付が入る', (await first()).day === '2027-02-08', await first());
// 描いた選択肢。
await press(`${mod}+Home`, 'ArrowRight', 'Enter'); await wait(250); s = await say();
ok('選択肢の名前', s.role === 'option' && /部屋/.test(s.name), s);
await axe('描いた選択肢', EDITING);
await press('ArrowDown', 'Enter'); await wait(150); ok('部屋が替わる', (await first()).room === '緑', await first());
// 描いた右クリックのメニュー。
await press(`${mod}+Home`, 'ArrowRight', 'ArrowRight', 'Shift+F10'); await wait(250); s = await say();
ok('描いたメニューの中へ', s.role === 'menuitem' && s.name !== '', s);
const items = await page.evaluate(() => [...document.querySelectorAll('.menu [role^="menuitem"]')].map((m) => `${m.textContent}${m.disabled ? '(不可)' : ''}`));
ok('標準の項目が描かれる', items.some((x) => /ここから範囲を選ぶ/.test(x)) && items.some((x) => /メモ/.test(x)), items);
await axe('描いた右クリックのメニュー'); ok('メニューのボタンの大きさ', (await small('.menu')).length === 0, await small('.menu'));
s = await until(/メモを/, 'ArrowDown'); await press('Enter'); await wait(400); s = await say();
ok('描いたメモの画面の入力欄へ', s.role === 'textbox' && s.name !== '', s);
await axe('描いたメモの画面');
await type('車いす 1 名'); await press('Tab'); s = await say(); ok('Tab で描いたボタンへ', s.role === 'button', s);
s = await until(/保存/, 'Tab', 5); await press('Enter'); await wait(250);
ok('メモが保存される', (await page.evaluate(() => window.notes.length)) === 1);
s = await say(); ok('表へ戻り、メモが説明で読まれる', s.role === 'gridcell' && /車いす/.test(s.description), s);
// メニューの Tab / Esc。
await press('Shift+F10'); await wait(200); await press('Escape'); await wait(80); s = await say(); ok('Esc でセルへ', s.role === 'gridcell', s);
// 描いた列メニュー: 移動と幅。
await press('Alt+ArrowDown'); await wait(250); s = await say(); ok('描いた列メニューの中へ', /^menuitem/.test(s.role), s);
const cols = await page.evaluate(() => [...document.querySelectorAll('.menu [role^="menuitem"]')].map((m) => m.textContent));
ok('列メニューに移動と幅', cols.some((x) => /右へ移動/.test(x)) && cols.some((x) => /列の幅/.test(x)), cols);
await axe('描いた列メニュー');
s = await until(/右へ移動/, 'ArrowDown'); await live(); await press('Enter'); await wait(300);
ok('列が動き、知らせが読まれる', (await live()).some((x) => /列目/.test(x)));
s = await say(); ok('セルへ戻る', s.role === 'gridcell' && s.inGrid, s);
await press('Alt+ArrowDown'); await wait(250); s = await until(/列の幅…/, 'ArrowDown'); await press('Enter'); await wait(300); s = await say();
ok('幅の欄(描いたメニューから)', /幅/.test(s.name) && /spinbutton|textbox/.test(s.role), s);
await axe('幅の欄'); await press('Escape'); await wait(100); s = await say(); ok('Esc でセルへ(2)', s.role === 'gridcell', s);
// 描いたフィルター。
await press(`${mod}+Home`, 'ArrowRight', 'Alt+ArrowDown'); await wait(250); s = await until(/フィルター/, 'ArrowDown'); await press('Enter'); await wait(500); s = await say();
ok('描いたフィルターの中へ', s.tag === 'BUTTON' || s.inGrid === false, s);
await axe('描いたフィルター');
s = await until(/橙の部屋|橙/, 'Tab', 8); await live(); await press('Enter'); await wait(700); s = await say();
ok('押した印と、件数の知らせ', (s.pressed === 'true' || s.pressed === true) && (await live()).some((x) => /行のうち/.test(x)), s);
await press('Escape'); await wait(150); s = await say(); ok('Esc で表へ', s.inGrid && ['gridcell', 'group'].includes(s.role) && s.name !== '', s);
// 描いた検索バー。
await press(`${mod}+f`); await wait(200); s = await say(); ok('描いた検索バーの欄', /textbox|searchbox/.test(s.role) && s.name !== '', s);
await axe('描いた検索バー'); await type('田中'); await press('Enter'); await wait(300);
ok('件数の知らせ', (await live()).some((x) => /\d/.test(x))); await press('Escape'); await wait(100);
// 検査に通らない値。
await press(`${mod}+Home`); const colKey = () => page.evaluate(() => document.getElementById(document.activeElement.getAttribute('aria-activedescendant') ?? '')?.dataset.ssgColKey);
for (let i = 0; i < 6 && (await colKey()) !== 'seats'; i += 1) await press('ArrowRight'); // 列を動かした後なので、鍵で探す
await press('Enter', `${mod}+a`); await type('0'); await press('Enter'); await wait(200); await press('ArrowUp'); s = await say();
ok('通らない値の理由', s.description.length > 3, s);
await wait(500); // ツールチップが出終わるのを待つ(途中は薄い)
await axe('見た目なしの CSS + 自分の見た目(操作の後)');
await t.end();