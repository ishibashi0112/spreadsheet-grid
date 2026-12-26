// カード表示の試作の確かめ(実ブラウザ・スマホの大きさ)。先に README の手順で開発サーバーを起動します。
import playwright from 'playwright-core';
const BASE = process.env.SPIKE_BASE ?? 'http://127.0.0.1:5195/';
const only = process.argv[2];
const browser = await playwright.chromium.launch({ executablePath: '/opt/pw-browsers/chromium' });
let pass = 0, fail = 0;
const ok = (name, condition, extra = '') => { if (condition) pass++; else fail++; console.log(`${condition ? 'ok  ' : 'FAIL'} ${name}${extra !== '' ? ` … ${extra}` : ''}`); };
const scenario = async (name, query, run) => {
  if (only && !name.startsWith(only)) return;
  const context = await browser.newContext({ viewport: { width: 390, height: 780 }, hasTouch: true, isMobile: true });
  const page = await context.newPage();
  page.setDefaultTimeout(4000);
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('console', (message) => { if (['error', 'warning'].includes(message.type()) && !message.text().includes('404')) errors.push(message.text().slice(0, 200)); });
  await page.goto(`${BASE}?bar=grid&${query}`);
  await page.waitForSelector('.ssg-card, .ssg-body-cell');
  await page.waitForTimeout(300);
  const h = {
    page,
    row: (id) => page.evaluate((key) => window.spike.getRows().find((row) => row.id === key), id),
    cards: () => page.$$eval('.ssg-card[data-row-key]', (list) => list.map((element) => element.getAttribute('data-row-key'))),
    card: (id) => page.locator(`.ssg-card[data-row-key="${id}"] .ssg-card-button`),
    field: (key) => page.locator(`[data-ssg-card-field="${key}"]`),
    main: () => page.locator('[data-ssg-card-main]'),
    title: () => page.locator('.ssg-card-form h2').textContent(),
    count: () => page.locator('.ssg-card-form-header > span').first().textContent(),
    back: async () => { await page.locator('.ssg-card-form-header .ssg-card-form-back').tap(); await page.waitForSelector('.ssg-card-form', { state: 'detached' }); },
    wait: (ms = 120) => page.waitForTimeout(ms),
  };
  try { await run(h); } catch (error) { ok(`${name}: 途中で止まった`, false, String(error).split('\n')[0]); }
  ok(`${name}: 例外と警告なし`, errors.length === 0, [...new Set(errors)].slice(0, 3).join(' | '));
  await context.close();
};

await scenario('edit', '', async (h) => {
  await h.card('P-1010').tap();
  ok('edit: 押したカードの画面が開く', (await h.count()) === '10 / 150', await h.count());
  await h.field('count').fill('-5');
  await h.main().tap(); await h.wait();
  ok('edit: 検査に掛かると留まる', (await h.count()) === '10 / 150' && (await h.page.locator('.ssg-card-field-message').count()) === 1, await h.page.locator('.ssg-card-field-message').first().textContent().catch(() => ''));
  ok('edit: 掛かった値は書かれない', (await h.row('P-1010')).count === null);
  await h.field('count').fill('４２');
  await h.field('ok').tap();
  await h.main().tap(); await h.wait();
  const saved = await h.row('P-1010');
  ok('edit: 保存(全角の数も)して次へ', saved.count === 42 && saved.ok === true && (await h.count()) === '11 / 150', JSON.stringify([saved.count, saved.ok, await h.count()]));
  await h.back();
  ok('edit: 一覧に出る + 未保存の印', (await h.page.locator('.ssg-card[data-row-key="P-1010"]').textContent()).includes('42') && (await h.page.locator('.ssg-card[data-row-key="P-1010"] .ssg-card-unsaved').count()) === 1);
  await h.page.getByRole('button', { name: '元に戻す' }).tap(); await h.wait();
  const undone = await h.row('P-1010');
  ok('edit: 元に戻す 1 回で 2 つの欄とも戻る', undone.count === null && undone.ok === false, JSON.stringify([undone.count, undone.ok]));
  await h.card('P-1011').tap();
  await h.field('memo').fill('打ちかけ');
  await h.page.getByRole('button', { name: '前へ' }).tap(); await h.wait();
  ok('edit: 保存していない変更は確かめる', await h.page.locator('.ssg-card-ask').isVisible());
  await h.page.getByText('変更を捨てる').tap(); await h.wait();
  ok('edit: 捨てると前の行へ', (await h.count()) === '10 / 150' && (await h.row('P-1011')).memo === '');
  await h.field('memo').fill('打ちかけ');
  await h.page.getByRole('button', { name: '前へ' }).tap(); await h.wait();
  await h.page.getByText('保存して前へ').tap(); await h.wait();
  ok('edit: 保存して前の行へ', (await h.count()) === '9 / 150' && (await h.row('P-1010')).memo === '打ちかけ');
});

// 右へ払って戻る(CDP の本物の指)。
await scenario('swipe', '', async (h) => {
  const cdp = await h.page.context().newCDPSession(h.page);
  const send = (type, x, y) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y }] });
  const swipe = async (from, to, { steps = 8, pause = 16, hold = 0, y2 = from[1], end = true } = {}) => {
    await send('touchStart', ...from);
    for (let i = 1; i <= steps; i++) { await send('touchMove', from[0] + ((to - from[0]) * i) / steps, from[1] + ((y2 - from[1]) * i) / steps); await h.page.waitForTimeout(pause); }
    if (hold) await h.page.waitForTimeout(hold);
    if (end) await send('touchEnd');
  };
  const shift = () => h.page.$eval('.ssg-card-form', (element) => new DOMMatrix(getComputedStyle(element).transform).m41);
  const open = () => h.page.locator('.ssg-card-form').count();
  const start = async (id) => { await h.card(id).tap(); await h.page.waitForSelector('.ssg-card-form'); await h.wait(400); };
  await start('P-1003');
  await swipe([150, 620], 250, { end: false });
  ok('swipe: 画面が指に付いてくる', Math.abs((await shift()) - 92) < 3, String(await shift()));
  await h.page.waitForTimeout(150); await send('touchEnd'); await h.wait(400);
  ok('swipe: 途中で止めて離すと元に戻る', (await open()) === 1 && (await shift()) === 0);
  await swipe([100, 620], 330, { hold: 150 }); await h.wait(400);
  ok('swipe: 大きく引いて離すと一覧へ', (await open()) === 0);
  await start('P-1003');
  await swipe([150, 620], 230, { steps: 4, pause: 8 }); await h.wait(400);
  ok('swipe: 短く払っても一覧へ', (await open()) === 0);
  await start('P-1003');
  await swipe([6, 620], 250); await h.wait(400);
  ok('swipe: 左端からでも一覧へ', (await open()) === 0);
  await start('P-1003');
  const box = await h.field('memo').boundingBox();
  await swipe([box.x + 20, box.y + 20], 380, { steps: 6 }); await h.wait(400);
  ok('swipe: 欄の上から払っても一覧へ(欄は開かない)', (await open()) === 0);
  await start('P-1003');
  await h.field('count').tap(); await h.wait(300);
  const focused = await h.field('count').boundingBox();
  await swipe([focused.x + 20, focused.y + 20], 380); await h.wait(400);
  ok('swipe: 打っている欄の中の横の動きでは戻らない', (await open()) === 1 && (await shift()) === 0);
  await h.page.setViewportSize({ width: 390, height: 420 }); await h.wait();
  await swipe([200, 300], 225, { y2: 160 }); await h.wait(300);
  ok('swipe: 縦に動かすとスクロール', (await shift()) === 0 && (await h.page.$eval('.ssg-card-form-fields', (element) => element.scrollTop)) > 50);
  await h.page.setViewportSize({ width: 390, height: 780 }); await h.wait();
  await swipe([300, 620], 60); await h.wait(400);
  ok('swipe: 左へ払っても動かない', (await open()) === 1 && (await shift()) === 0);
  await h.field('count').fill('8');
  await swipe([100, 640], 330); await h.wait(400);
  ok('swipe: 保存していない変更は確かめる', (await open()) === 1 && (await shift()) === 0 && (await h.page.locator('.ssg-card-ask').isVisible()));
  await swipe([100, 200], 330); await h.wait(400);
  ok('swipe: 確かめている間は払えない', (await open()) === 1 && (await shift()) === 0);
  await h.page.getByText('保存して一覧へ').tap(); await h.wait(400);
  ok('swipe: 保存して一覧へ', (await open()) === 0 && (await h.row('P-1003')).count === 8);
  await start('P-1004');
  await h.field('count').fill('-5');
  await h.page.locator('.ssg-card-form-header .ssg-card-form-back').tap(); await h.wait();
  await h.page.getByText('保存して一覧へ').tap(); await h.wait(400);
  ok('swipe: 検査に掛かる値は保存せず留まる', (await open()) === 1 && (await h.page.locator('.ssg-card-field-message').count()) === 1 && !(await h.page.locator('.ssg-card-ask').isVisible()));
});

await scenario('select', 's=select', async (h) => {
  await h.page.locator('.ssg-card-check').nth(1).tap(); await h.page.locator('.ssg-card-check').nth(2).tap(); await h.wait();
  const keys = await h.page.evaluate(() => window.spike.grid.current.getSelectedRowKeys());
  ok('select: 行の選択が表と同じ状態に入る', keys.join() === 'P-1002,P-1003', keys.join());
});

await scenario('filter', '', async (h) => {
  await h.page.locator('input.ssg-bar-input').first().fill('カッター'); await h.wait(500);
  const cards = await h.cards();
  ok('filter: 全体の検索が効く', cards.length > 0 && cards.length <= 10, cards.slice(0, 4).join());
  await h.page.evaluate(() => window.spike.grid.current.applyState({ filters: { globalFilter: '' }, sort: [{ columnKey: 'book', direction: 'desc' }] }));
  await h.wait(300);
  const sorted = await h.page.$$eval('.stock-main small', (list) => list.slice(0, 5).map((element) => Number(element.textContent.split('帳簿 ')[1])));
  ok('filter: 並べ替えが効く', sorted.every((value, i) => i === 0 || sorted[i - 1] >= value), sorted.join());
});

await scenario('todo', '', async (h) => {
  await h.page.getByText('未確認だけ').tap(); await h.wait(200);
  const before = await h.cards();
  await h.card(before[0]).tap();
  const next = before[1];
  await h.field('count').fill('5'); await h.field('ok').tap();
  await h.main().tap(); await h.wait(300);
  const title = await h.count();
  const nowRow = await h.page.evaluate(() => [...document.querySelectorAll('.ssg-card-form .ssg-card-field-value')].at(-1).textContent);
  ok('todo: 保存で一覧から外れても次の行へ進む', nowRow === next, `${nowRow} / 期待 ${next} / ${title}`);
  await h.main().tap(); await h.wait(200);
  ok('todo: 変えずに「次へ」も 1 件ずつ', (await h.page.evaluate(() => [...document.querySelectorAll('.ssg-card-form .ssg-card-field-value')].at(-1).textContent)) === before[2]);
});

await scenario('last', '', async (h) => {
  await h.page.evaluate(() => window.spike.grid.current.scrollToBottom()); await h.wait(400);
  const cards = await h.cards();
  ok('last: 末尾までスクロールできる', cards.includes('P-1150'), cards.at(-1));
  const gap = await h.page.evaluate(() => { const c = document.querySelector('.ssg-scroll-container').getBoundingClientRect(); const l = document.querySelector('.ssg-card[data-row-key="P-1150"]').getBoundingClientRect(); return Math.round(l.bottom - c.bottom); });
  ok('last: 最後のカードが切れない', Math.abs(gap) <= 1, String(gap));
  await h.card('P-1150').tap(); await h.field('count').fill('7'); await h.main().tap(); await h.wait(200);
  await h.page.waitForSelector('.ssg-card-form', { state: 'detached' });
  ok('last: 最後の行の保存は一覧へ戻る', (await h.page.locator('.ssg-card-form').count()) === 0 && (await h.row('P-1150')).count === 7);
});

await scenario('switch', '', async (h) => {
  await h.page.evaluate(() => window.spike.grid.current.scrollToRow(60, { align: 'start' })); await h.wait(400);
  const first = (await h.page.evaluate(() => { const top = document.querySelector('.ssg-scroll-container').getBoundingClientRect().top; return [...document.querySelectorAll('.ssg-card')].find((c) => c.getBoundingClientRect().bottom > top + 2)?.dataset.rowKey; }));
  await h.page.getByRole('button', { name: '表', exact: true }).tap(); await h.wait(500);
  const rowTop = await h.page.evaluate(() => { const c = document.querySelector('.ssg-scroll-container').getBoundingClientRect(); const r = [...document.querySelectorAll('.ssg-body-row')].find((x) => x.getBoundingClientRect().bottom > c.top + 40 + 2); return r?.dataset.rowKey; });
  ok('switch: カード → 表で見ていた行を保つ', first === rowTop, `${first} → ${rowTop}`);
  await h.page.getByRole('button', { name: 'カード', exact: true }).tap(); await h.wait(500);
  const back = (await h.page.evaluate(() => { const top = document.querySelector('.ssg-scroll-container').getBoundingClientRect().top; return [...document.querySelectorAll('.ssg-card')].find((c) => c.getBoundingClientRect().bottom > top + 2)?.dataset.rowKey; }));
  ok('switch: 表 → カードで見ていた行を保つ', back === rowTop, `${rowTop} → ${back}`);
  await h.card(back).tap(); await h.field('memo').fill('回した');
  await h.page.evaluate(() => window.spike.setView('table')); await h.wait(400);
  ok('switch: 開いたまま表へ替えると、打ちかけを確かめる', (await h.field('memo').inputValue()) === '回した' && (await h.page.locator('.ssg-card-ask').isVisible()));
  await h.page.locator('.ssg-card-ask-save').tap(); await h.wait(600);
  ok('switch: 保存すると表へ', (await h.row(back)).memo === '回した' && (await h.page.locator('.ssg-card-form').count()) === 0 && (await h.page.locator('.ssg-body-row').count()) > 0);
});

await scenario('group', 's=group', async (h) => {
  const groups = await h.page.locator('.ssg-card--group').count();
  ok('group: グループの見出しが出る', groups > 0, String(groups));
  const before = (await h.cards()).length;
  await h.page.locator('.ssg-card--group button').first().tap(); await h.wait(300);
  ok('group: 閉じられる', (await h.page.locator('.ssg-card--group button').first().getAttribute('aria-expanded')) === 'false', `${before} → ${(await h.cards()).length}`);
  await h.page.locator('.ssg-card--group button').first().tap(); await h.wait(300);
  const last = await h.page.evaluate(() => { const all = [...document.querySelectorAll('.ssg-card')]; return all.find((x) => !x.matches('.ssg-card--group'))?.dataset.rowKey; });
  await h.card(last).tap(); await h.wait(200);
  ok('group: 編集画面が開く', (await h.page.locator('.ssg-card-form').count()) === 1);
});

await scenario('label', 's=label', async (h) => {
  ok('label: ラベル行が見出しで出る', (await h.page.locator('.ssg-card--label').count()) > 0, await h.page.locator('.ssg-card--label').first().textContent());
  const cards = await h.cards();
  await h.card(cards[3]).tap(); await h.main().tap(); await h.wait(200);
  ok('label: 「次へ」はラベル行を飛ばす', (await h.page.evaluate(() => [...document.querySelectorAll('.ssg-card-form .ssg-card-field-value')].at(-1).textContent)) === cards[4], cards[4]);
});

await scenario('page', 's=page', async (h) => {
  ok('page: 1 ページ 20 件', (await h.page.locator('.ssg-pager').count()) > 0);
  await h.page.evaluate(() => window.spike.grid.current.setPage(1)); await h.wait(400);
  const cards = await h.cards();
  ok('page: 2 ページ目', cards[0] === 'P-1021', cards[0]);
  await h.card('P-1022').tap(); await h.wait();
  ok('page: 編集画面の番号は通し', (await h.count()) === '22 / 150', await h.count());
  await h.field('count').fill('3'); await h.main().tap(); await h.wait(200);
  ok('page: 2 ページ目でも保存できる', (await h.row('P-1022')).count === 3 && (await h.count()) === '23 / 150', await h.count());
});

await scenario('editors', 's=editors', async (h) => {
  await h.card('P-1002').tap();
  await h.field('shelf').tap(); await h.field('shelf').fill('zz'); await h.field('memo').tap(); await h.field('kind').selectOption({ label: '工具' }); await h.wait();
  ok('editors: 欄を離れると検査', (await h.page.locator('.ssg-card-field-message').textContent().catch(() => '')).includes('A-01'));
  await h.field('shelf').fill('B-09'); await h.field('date').fill('2026-12-31'); await h.field('time').fill('09:30');
  await h.field('tags').tap(); await h.wait(300);
  await h.page.locator('.ssg-card-picker-option', { hasText: '要確認' }).tap(); await h.page.locator('.ssg-card-picker-option', { hasText: '急ぎ' }).tap();
  await h.page.locator('.ssg-card-picker .ssg-card-form-back').last().tap(); await h.wait(300);
  await h.field('color').tap(); await h.page.getByRole('button', { name: '青' }).tap(); await h.wait();
  await h.main().tap(); await h.wait(200);
  const row = await h.row('P-1002');
  ok('editors: 文字・選択・日付・時刻・複数選択・自前のエディタ', row.shelf === 'B-09' && row.kind === '工具' && row.date === '2026-12-31' && row.time === '09:30' && row.tags?.join() === '急ぎ,要確認' && row.color === '青', JSON.stringify(row));
});

await scenario('rowcheck', 's=rowcheck', async (h) => {
  await h.card('P-1010').tap(); await h.field('ok').tap(); await h.main().tap(); await h.wait(200);
  ok('rowcheck: validateRow の検査が欄に出る', (await h.page.locator('.ssg-card-field-message').textContent().catch(() => '')).includes('実数'), await h.page.locator('.ssg-card-field-message').textContent().catch(() => 'なし'));
  await h.field('count').fill('8'); await h.main().tap(); await h.wait(200);
  const row = await h.row('P-1010');
  ok('rowcheck: 2 つの欄をまとめて検査して通る', row.ok === true && row.count === 8, JSON.stringify([row.ok, row.count]));
});

await scenario('ssrm', 's=ssrm', async (h) => {
  await h.page.waitForSelector('.ssg-card[data-row-key="P-1005"]');
  await h.card('P-1005').tap(); await h.field('memo').fill('サーバー'); await h.main().tap(); await h.wait(600);
  await h.back(); await h.wait(200);
  const memo = await h.page.evaluate(() => window.spike.grid.current.getRow('P-1005').memo);
  ok('ssrm: 保存が表の中の行に入る', memo === 'サーバー', memo);
});

await scenario('ssrm-fail', 's=ssrm&fail=1', async (h) => {
  await h.page.waitForSelector('.ssg-card[data-row-key="P-1005"]');
  await h.card('P-1005').tap(); await h.field('memo').fill('失敗'); await h.main().tap(); await h.wait(700);
  ok('ssrm-fail: 保存できなかったことが分かる', await h.page.getByText('サーバーに保存できませんでした').isVisible());
});

await scenario('keys', '', async (h) => {
  await h.page.locator('.ssg-shell').focus();
  await h.page.keyboard.press('ArrowDown'); await h.page.keyboard.press('ArrowDown'); await h.page.keyboard.press('ArrowDown'); await h.wait(200);
  const active = await h.page.locator('.ssg-card--active').getAttribute('data-row-key').catch(() => null);
  ok('keys: ↓ でカードが動く', active === 'P-1003' || active === 'P-1004', String(active));
  const described = await h.page.evaluate(() => { const shell = document.querySelector('.ssg-shell'); return document.getElementById(shell.getAttribute('aria-activedescendant'))?.getAttribute('role'); });
  ok('keys: aria-activedescendant がカードを指す', described === 'row', String(described));
  const before = JSON.stringify(await h.row(active));
  await h.page.keyboard.press('Delete'); await h.page.keyboard.type('abc'); await h.wait(200);
  ok('keys: 見えないセルを書き換えない', JSON.stringify(await h.row(active)) === before && (await h.page.locator('.ssg-cell-editor').count()) === 0);
  await h.page.keyboard.press('Enter'); await h.wait(300);
  ok('keys: Enter で編集画面', (await h.page.locator('.ssg-card-form').count()) === 1);
  await h.page.keyboard.press('Escape'); await h.wait(300);
  ok('keys: Esc で戻り、フォーカスが表へ', (await h.page.locator('.ssg-card-form').count()) === 0 && (await h.page.evaluate(() => document.activeElement?.className ?? '')).includes('ssg-shell'));
});
console.log(`\n${pass} ok / ${fail} FAIL`);
await browser.close();