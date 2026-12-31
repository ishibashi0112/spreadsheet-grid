// 追加(2.12.0 / アクセシビリティ): 引かずに動かす操作(案 A)の実ブラウザでの確かめ。
//   - 列: 列メニューの「左へ移動」「右へ移動」と Alt+Shift+← / →(アクティブセルは列に付いていく・読み上げの文・端では動かない)
//   - 列のグループ: メニューの「{グループ} を左へ / 右へ移動」
//   - 押すボタン: 離したときに動くか(押したまま外へずらせばやめられる)・click() でも動くか
//   - 行のチェック(Space)・ツールパネルのつまみ(↑↓)と位置(⇄)・フォーカスを受ける箱の名前
//   - 幅: 列メニューの「列の幅…」(↑↓・− ＋・打つ・Enter・Escape で元の幅・押すだけの操作)
import { open, check, summary, waitIdle, unexpectedPageErrors, header, FRAMEWORK, OUT } from './pw.mjs';

const only = process.env.ONLY;
const section = async (name, run) => {
  if (only === undefined || only === name) {
    await run();
  }
};

const announced = (page) => page.evaluate(() => document.querySelector('[data-ssg-announcer]')?.textContent?.replace(/\u00a0/g, '') ?? null);
const headerKeys = (page) =>
  page.evaluate(() =>
    [...document.querySelectorAll('.ssg-header-cell[data-ssg-col-key]')]
      .map((el) => [el.getBoundingClientRect().x, el.dataset.ssgColKey])
      .sort((a, b) => a[0] - b[0])
      .map(([, key]) => key),
  );
const headerWidth = (page, key) =>
  page.evaluate((k) => Math.round(document.querySelector(`.ssg-header-cell[data-ssg-col-key="${k}"]`).getBoundingClientRect().width), key);
const activeKey = (page) =>
  page.evaluate(() => {
    const id = document.activeElement?.getAttribute('aria-activedescendant');
    return (id && document.getElementById(id)?.getAttribute('data-ssg-col-key')) ?? id ?? null;
  });
const menuItem = (page, name) => page.locator('.ssg-menu-panel [role="menuitem"]', { hasText: name });

const openMenu = async (page, key) => {
  await header(page, key).hover();
  await header(page, key).locator('.ssg-icon-btn').click();
  await page.waitForSelector('.ssg-menu-panel');
};
const count_ = (page, selector) => page.evaluate((q) => document.querySelectorAll(q).length, selector);
const errorsOf = (label, pageErrors) =>
  check(`${label}: ページのエラーなし`, unexpectedPageErrors(pageErrors).length === 0, pageErrors);

await section('columns', async () => {
  const { page, close, pageErrors } = await open('basic', { viewport: { width: 1100, height: 640 } });
  await waitIdle(page, 400);
  const before = await headerKeys(page);
  const key = before[3];
  await openMenu(page, key);
  await page.screenshot({ path: `${OUT}/keyboard-moves-menu-${FRAMEWORK}.png` });
  const right = menuItem(page, '右へ移動').first();
  check('メニューにショートカットの文字', (await right.textContent()).includes('Alt+Shift+→'), await right.textContent());
  check('aria-keyshortcuts', (await right.getAttribute('aria-keyshortcuts')) === 'Alt+Shift+ArrowRight', await right.getAttribute('aria-keyshortcuts'));
  await right.click();
  await waitIdle(page, 200);
  const after = await headerKeys(page);
  check('押すだけで右へ 1 つ動く', after.indexOf(key) === before.indexOf(key) + 1, { before, after });
  check('読み上げの文', /を \d+ 列目へ動かしました$/.test((await announced(page)) ?? ''), await announced(page));
  check('メニューは閉じる', (await page.locator('.ssg-menu-panel').count()) === 0);

  // キーで動かす(アクティブセルは列に付いていく)。
  await page.locator(`.ssg-body-cell[data-ssg-col-key="${key}"]`).first().click();
  await page.keyboard.press('Alt+Shift+ArrowLeft');
  await waitIdle(page, 200);
  check('Alt+Shift+← で戻る', (await headerKeys(page)).join() === before.join(), await headerKeys(page));
  check('アクティブセルは列に付いていく', (await activeKey(page)) === key, await activeKey(page));
  // 端まで動かし続ける: 見えている所に残り、端で「動かせません」。
  let last = '';
  for (let i = 0; i < 20; i += 1) {
    await page.keyboard.press('Alt+Shift+ArrowRight');
    await waitIdle(page, 60);
    last = (await announced(page)) ?? '';
    if (last.includes('動かせません')) break;
  }
  check('端で「これより先へは動かせません」', last === 'これより先へは動かせません', last);
  const inView = await page.evaluate((k) => {
    const cell = [...document.querySelectorAll('.ssg-body-cell')].find((el) => el.dataset.ssgColKey === k);
    const box = document.querySelector('.ssg-scroll-container').getBoundingClientRect();
    const r = cell?.getBoundingClientRect();
    return r === undefined ? null : [Math.round(r.left - box.left), Math.round(box.right - r.right)];
  }, key);
  check('動かした列は見えている所に残る', inView !== null && inView[0] >= 0 && inView[1] >= -1, inView);
  errorsOf('列', pageErrors);
  await close();
});

await section('groups', async () => {
  const { page, close, pageErrors } = await open('groups', { viewport: { width: 1300, height: 640 } });
  await waitIdle(page, 400);
  const before = await headerKeys(page);
  await openMenu(page, 'qty');
  const texts = await page.locator('.ssg-menu-panel [role="menuitem"]').allTextContents();
  console.log(texts);
  await page.screenshot({ path: `${OUT}/keyboard-moves-groups-${FRAMEWORK}.png` });
  await menuItem(page, /売上 を右へ移動/).click();
  await waitIdle(page, 200);
  const after = await headerKeys(page);
  check('グループごと右へ動く', after.indexOf('qty') > before.indexOf('qty') && after.indexOf('price') === after.indexOf('qty') + 1, after);
  check('グループの読み上げ', /^売上 を \d+ 列目へ/.test((await announced(page)) ?? ''), await announced(page));
  errorsOf('グループ', pageErrors);
  await close();
});

await section('width', async () => {
  const { page, close, pageErrors } = await open('basic', { viewport: { width: 1100, height: 640 } });
  await waitIdle(page, 400);
  const key = (await headerKeys(page))[2];
  const start = await headerWidth(page, key);
  const openWidth = async () => {
    await openMenu(page, key);
    await menuItem(page, '列の幅…').click();
    await page.waitForSelector('.ssg-menu-width');
    await waitIdle(page, 100);
  };
  await openWidth();
  await page.screenshot({ path: `${OUT}/keyboard-moves-width-${FRAMEWORK}.png` });
  const input = page.locator('.ssg-menu-width input');
  check('役割はダイアログ', (await page.locator('.ssg-menu-panel').getAttribute('role')) === 'dialog');
  check('欄にフォーカス', await input.evaluate((el) => el === document.activeElement));
  check('今の幅が入っている', (await input.inputValue()) === String(start), [await input.inputValue(), start]);
  await page.keyboard.press('ArrowUp');
  await page.keyboard.press('ArrowUp');
  await waitIdle(page, 100);
  check('↑ 2 回で +20px', (await headerWidth(page, key)) === start + 20, await headerWidth(page, key));
  await page.keyboard.press('Escape');
  await waitIdle(page, 150);
  check('Escape で元の幅へ', (await headerWidth(page, key)) === start, await headerWidth(page, key));
  check('Escape で閉じる', (await page.locator('.ssg-menu-panel').count()) === 0);
  await openWidth();
  await page.locator('.ssg-menu-width button').nth(1).click();
  await waitIdle(page, 100);
  check('＋ で +10px', (await headerWidth(page, key)) === start + 10, await headerWidth(page, key));
  check('押した後の読み上げ', ((await page.locator('.ssg-menu-panel [role="status"]').textContent()) ?? '').includes(`${start + 10} ピクセル`));
  await page.locator('.ssg-menu-width button').nth(2).click();
  await waitIdle(page, 150);
  check('決定で閉じて幅は残る', (await page.locator('.ssg-menu-panel').count()) === 0 && (await headerWidth(page, key)) === start + 10);
  await openWidth();
  await page.keyboard.type('200');
  await waitIdle(page, 100);
  check('打った幅がその場で効く', (await headerWidth(page, key)) === 200, await headerWidth(page, key));
  await page.keyboard.press('Tab');
  await page.keyboard.press('Tab');
  await page.keyboard.press('Tab');
  await page.keyboard.press('Tab');
  check('Tab は欄の中を回る', await input.evaluate((el) => el === document.activeElement), await page.evaluate(() => document.activeElement?.outerHTML.slice(0, 120)));
  await page.keyboard.press('Enter');
  await waitIdle(page, 150);
  check('Enter で閉じて表へ戻る', (await page.locator('.ssg-menu-panel').count()) === 0 && (await headerWidth(page, key)) === 200);
  check('閉じた後のフォーカスは画面の中', await page.evaluate(() => document.activeElement !== document.body), await page.evaluate(() => document.activeElement?.className));
  errorsOf('幅', pageErrors);
  await close();
});

// ── 行の移動(行のドラッグを使う表) ──
const cellBox = (page, rowIndex, key) =>
  page.locator(`.ssg-body-row[data-row-index="${rowIndex}"] .ssg-body-cell[data-ssg-col-key="${key}"]`).first().boundingBox();
const clickCell = async (page, rowIndex, key, options = {}) => {
  const box = await cellBox(page, rowIndex, key);
  await page.mouse.click(box.x + Math.min(box.width / 2, 30), box.y + box.height / 2, options);
  await waitIdle(page, 200);
};
const ids = (page, count = 8) => page.evaluate((c) => window.__rows().slice(0, c).map((row) => row.id), count);
const activeRowKey = (page) => page.evaluate(() => window.__grid.getRowKey(window.__grid.getActiveCell()?.row ?? -1));
const activeCell = (page) => page.evaluate(() => window.__grid.getActiveCell());
const disabledOf = async (page, name) => {
  const item = menuItem(page, name).first();
  return (await item.count()) === 0 ? null : (await item.isDisabled()) || (await item.getAttribute('aria-disabled')) === 'true';
};
const standardMenu = (page, extra = {}) =>
  page.evaluate((e) => window.__setProps({ enableContextMenu: 'standard', getContextMenuItems: undefined, ...e }), extra);

await section('rows', async () => {
  const { page, close, pageErrors } = await open('rowdrag', { query: 'n=60', viewport: { width: 1200, height: 700 } });
  await standardMenu(page);
  await waitIdle(page, 300);
  const before = await ids(page);
  // 動かせない行(id が 10 の倍数)を避けて 3 行目から。
  await clickCell(page, 3, 'name');
  const key = await activeRowKey(page);
  await page.keyboard.press('Alt+Shift+ArrowDown');
  await waitIdle(page, 400);
  const after = await ids(page);
  check('Alt+Shift+↓ で 1 行下へ', after[4] === before[3] && after[3] === before[4], { before, after });
  check('アクティブセルは動いた行に付いていく', (await activeRowKey(page)) === key && (await activeCell(page)).row === 4, await activeCell(page));
  check('動かした後の読み上げの文', (await announced(page))?.includes('5 行目へ動かしました'), await announced(page));
  await page.keyboard.press('Alt+Shift+ArrowUp');
  await waitIdle(page, 400);
  check('Alt+Shift+↑ で元の位置へ', JSON.stringify(await ids(page)) === JSON.stringify(before), await ids(page));
  // メニュー(押すだけの操作)。
  await clickCell(page, 3, 'name', { button: 'right' });
  const down = menuItem(page, '行を下へ動かす').first();
  check('右クリックのメニューに項目とショートカット', (await down.getAttribute('aria-keyshortcuts')) === 'Alt+Shift+ArrowDown', await down.getAttribute('aria-keyshortcuts'));
  await page.screenshot({ path: `${OUT}/keyboard-moves-rowmenu-${FRAMEWORK}.png` });
  await down.click();
  await waitIdle(page, 400);
  check('メニューから 1 行下へ', (await ids(page))[4] === before[3], await ids(page));
  check('メニューの後のフォーカスはグリッド', await page.evaluate(() => document.activeElement?.closest('.ssg-root') !== null && document.activeElement !== document.body));
  await page.keyboard.press('Control+z');
  await waitIdle(page, 400);
  check('元に戻す 1 回で戻る', JSON.stringify(await ids(page)) === JSON.stringify(before), await ids(page));
  // 端と動かせない行。
  const first = await page.evaluate(() => window.__rows().findIndex((row) => row.id % 10 !== 0));
  const locked = await page.evaluate(() => window.__rows().findIndex((row) => row.id % 10 === 0));
  await clickCell(page, locked, 'name', { button: 'right' });
  check('isRowDraggable が false の行は押せない形', (await disabledOf(page, '行を下へ動かす')) === true, { locked });
  await page.keyboard.press('Escape');
  await waitIdle(page, 150);
  if (first === 0) {
    await clickCell(page, 0, 'name');
    await page.keyboard.press('Alt+Shift+ArrowUp');
    await waitIdle(page, 200);
    check('先頭の行はこれより上へ動かない', JSON.stringify(await ids(page)) === JSON.stringify(before), await announced(page));
  }
  // 見えている範囲の下の端で続けて押すと、動いた行を見せるためにスクロールする。
  await page.evaluate(() => window.__grid.selectCell(1, window.__grid.getColIndex('name')));
  await clickCell(page, 1, 'name');
  const walker = await activeRowKey(page);
  for (let i = 0; i < 25; i += 1) {
    await page.keyboard.press('Alt+Shift+ArrowDown');
    await page.waitForTimeout(30);
  }
  await waitIdle(page, 500);
  const seen = await page.evaluate(() => {
    const cell = window.__grid.getActiveCell();
    const el = document.querySelector(`.ssg-body-row[data-row-index="${cell.row}"] .ssg-body-cell[data-ssg-col-key="name"]`)?.getBoundingClientRect();
    const box = document.querySelector('.ssg-root').getBoundingClientRect();
    return { row: cell.row, inside: el !== undefined && el.top >= box.top && el.bottom <= box.bottom };
  });
  check('続けて 25 回押すと 25 行下へ動き、見える所に居る', seen.row === 26 && seen.inside && (await activeRowKey(page)) === walker, seen);
  // 並べ替えている間は動かさず、理由を読み上げる。
  await page.evaluate(() => window.__grid.applyState({ sort: [{ columnKey: 'name', direction: 'desc' }] }));
  await waitIdle(page, 300);
  const sorted = await ids(page, 60);
  await page.keyboard.press('Alt+Shift+ArrowDown');
  await waitIdle(page, 200);
  check('並べ替えている間は動かない', JSON.stringify(await ids(page, 60)) === JSON.stringify(sorted), await announced(page));
  check('動かせない理由を読み上げる', ((await announced(page)) ?? '').length > 0 && !(await announced(page)).includes('行目へ動かしました'), await announced(page));
  errorsOf('rows', pageErrors);
  await close();
});

// ── 連続データで埋める・コピーで埋める(フィルハンドルを使う表) ──
await section('fill', async () => {
  const { page, close, pageErrors } = await open('basic', { query: 'n=60', viewport: { width: 1200, height: 700 } });
  await standardMenu(page, { fillHandle: true });
  await waitIdle(page, 300);
  const qty = (count = 8) => page.evaluate((c) => window.__rows().slice(0, c).map((row) => row.qty), count);
  const col = await page.evaluate(() => window.__grid.getColIndex('qty'));
  await page.evaluate(() =>
    window.__setRows(window.__rows().map((row, i) => (i === 0 ? { ...row, qty: 10 } : i === 1 ? { ...row, qty: 20 } : i < 6 ? { ...row, qty: null } : row))),
  );
  await waitIdle(page, 300);
  const rest = (await qty(8)).slice(6);
  const select = (from, to) => page.evaluate(([a, b, c]) => window.__grid.selectRange({ start: { row: a, col: c }, end: { row: b, col: c } }), [from, to, col]);
  await select(0, 5);
  await waitIdle(page, 200);
  await clickCell(page, 2, 'qty', { button: 'right' });
  const series = menuItem(page, '連続データで埋める').first();
  check('見込みの値が項目の名前に入る', (await series.textContent()).includes('30') && (await series.textContent()).includes('40'), await series.textContent());
  await page.screenshot({ path: `${OUT}/keyboard-moves-fillmenu-${FRAMEWORK}.png` });
  await series.click();
  await waitIdle(page, 300);
  check('連続データで埋まる', JSON.stringify(await qty(6)) === '[10,20,30,40,50,60]' && JSON.stringify((await qty(8)).slice(6)) === JSON.stringify(rest), await qty(8));
  check('埋めた数を読み上げる', (await announced(page))?.includes('4 個のセルを埋めました'), await announced(page));
  await page.keyboard.press('Control+z');
  await waitIdle(page, 300);
  check('元に戻す 1 回で戻る(埋める)', JSON.stringify(await qty(6)) === '[10,20,null,null,null,null]', await qty(6));
  // キーだけの道: Shift+矢印で選び、Shift+F10 で開いて選ぶ。
  await clickCell(page, 0, 'qty');
  for (let i = 0; i < 5; i += 1) {
    await page.keyboard.press('Shift+ArrowDown');
  }
  await page.keyboard.press('Shift+F10');
  await waitIdle(page, 250);
  for (let i = 0; i < 20; i += 1) {
    if (await page.evaluate(() => document.activeElement?.textContent?.startsWith('コピーで埋める') === true)) {
      break;
    }
    await page.keyboard.press('ArrowDown');
  }
  await page.keyboard.press('Enter');
  await waitIdle(page, 300);
  check('キーだけで「コピーで埋める」', JSON.stringify(await qty(6)) === '[10,20,10,20,10,20]', await qty(6));
  // 空の無い範囲・1 セルでは押せない形。
  await clickCell(page, 2, 'qty', { button: 'right' });
  check('空のセルが無い範囲では押せない形', (await disabledOf(page, 'コピーで埋める')) === true);
  await page.keyboard.press('Escape');
  await waitIdle(page, 150);
  await clickCell(page, 9, 'name', { button: 'right' });
  check('1 セルだけでは押せない形', (await disabledOf(page, '連続データで埋める')) === true);
  await page.keyboard.press('Escape');
  await page.evaluate(() => window.__setProps({ fillHandle: false }));
  await waitIdle(page, 200);
  await clickCell(page, 3, 'qty', { button: 'right' });
  check('fillHandle を外すと項目は出ない', (await disabledOf(page, 'コピーで埋める')) === null);
  errorsOf('fill', pageErrors);
  await close();
});

// ── 引かずに範囲を選ぶ(Shift+F8 で足す・右クリックの「ここから範囲を選ぶ」) ──
await section('ranges', async () => {
  const { page, close, pageErrors } = await open('basic', { query: 'n=60', viewport: { width: 1200, height: 700 } });
  await standardMenu(page, {});
  await waitIdle(page, 300);
  const ranges = () =>
    page.evaluate(() =>
      window.__grid.getSelectionRanges().map((it) => (it.range ? `${it.range.start.row}:${it.range.start.col}-${it.range.end.row}:${it.range.end.col}` : it.type)),
    );
  const col = (key) => page.evaluate((k) => window.__grid.getColIndex(k), key);
  const qty = await col('qty');
  const name = await col('name');
  const notice = () => page.evaluate(() => document.querySelector('.ssg-grid-notice')?.textContent ?? null);
  await clickCell(page, 0, 'name');
  await page.keyboard.press('Shift+ArrowDown');
  await page.keyboard.press('Shift+F8');
  await waitIdle(page, 150);
  check('Shift+F8 で案内が出る', (await notice())?.includes('範囲を足します') === true, await notice());
  await page.screenshot({ path: `${OUT}/keyboard-moves-addrange-${FRAMEWORK}.png` });
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('Shift+ArrowDown');
  await waitIdle(page, 150);
  check('矢印で移って足し、Shift+矢印で広げる', JSON.stringify(await ranges()) === JSON.stringify([`0:${name}-1:${name}`, `3:${name}-4:${name}`]), await ranges());
  await page.keyboard.press('Shift+F8');
  await page.keyboard.press('Control+End');
  await waitIdle(page, 300);
  check('Shift+F8 の後の Ctrl+End も足す', (await ranges()).length === 3, await ranges());
  await page.keyboard.press('Shift+F8');
  await page.keyboard.press('Escape');
  await page.keyboard.press('ArrowUp');
  await waitIdle(page, 150);
  check('Escape でやめた後の矢印は 1 つだけ選ぶ', (await ranges()).length === 1, await ranges());
  // 右クリックの「ここから範囲を選ぶ」: 途中でスクロールしてから、終わりを押す。
  await page.keyboard.press('Control+Home');
  await waitIdle(page, 300);
  await clickCell(page, 2, 'name', { button: 'right' });
  await menuItem(page, 'ここから範囲を選ぶ').click();
  await waitIdle(page, 150);
  check('終わりを待つ案内とポインタの形', (await notice())?.includes('終わりのセル') === true && (await page.evaluate(() => getComputedStyle(document.querySelector('.ssg-body-row [data-ssg-col-key="name"]')).cursor)) === 'cell', await page.evaluate(() => [...document.querySelectorAll('.ssg-body-row[data-row-index="3"] .ssg-body-cell')].map((el) => `${el.className} ${getComputedStyle(el).cursor}`).slice(0, 3)));
  await page.screenshot({ path: `${OUT}/keyboard-moves-rangepick-${FRAMEWORK}.png` });
  // 40 行目が下端に来ないようにする(重なって出るスクロールバーのブラウザでは、下端の行を押すとバーに当たる = BR-4)。
  await page.evaluate(() => window.__grid.scrollToRow(43));
  await waitIdle(page, 300);
  await clickCell(page, 40, 'qty');
  await waitIdle(page, 150);
  check('スクロールしてから押しても範囲になる', JSON.stringify(await ranges()) === JSON.stringify([`2:${name}-40:${qty}`]), await ranges());
  await clickCell(page, 37, 'name');
  check('その次に押したセルは 1 つだけ', JSON.stringify(await ranges()) === JSON.stringify([`37:${name}-37:${name}`]), await ranges());
  // チェックボックスのセルを終わりに押しても、値は変わらない。
  const flag = await page.evaluate(() => (window.__grid.getColIndex('active') >= 0 ? 'active' : null));
  if (flag !== null) {
    const value = () => page.evaluate((k) => window.__rows()[39][k], flag);
    const before = await value();
    await clickCell(page, 37, 'name', { button: 'right' });
    await menuItem(page, 'ここから範囲を選ぶ').click();
    await clickCell(page, 39, flag);
    await waitIdle(page, 150);
    check('チェックボックスのセルで終えても値は変わらない', (await value()) === before && (await ranges()).length === 1, { ranges: await ranges(), before, after: await value() });
  }
  // キーで項目を選び、Escape でやめる。
  await clickCell(page, 37, 'name');
  await page.keyboard.press('Shift+F10');
  await waitIdle(page, 200);
  await menuItem(page, 'ここから範囲を選ぶ').press('Enter');
  await waitIdle(page, 150);
  const onGrid = await page.evaluate(() => document.activeElement?.closest('.ssg-root') !== null && document.activeElement !== document.body);
  await page.keyboard.press('Escape');
  await waitIdle(page, 150);
  check('キーで選んだ後はフォーカスが表に戻り、Escape でやめる', onGrid && (await count_(page, '[data-ssg-range-pick]')) === 0, { onGrid });
  errorsOf('ranges', pageErrors);
  await close();
});

// ── マウスを乗せると出るツールチップをキーで出す(Shift+F2。WCAG 2.1.1) ──
await section('tooltip', async () => {
  const { page, close, pageErrors } = await open('basic', { query: 'n=60', viewport: { width: 1200, height: 700 } });
  const tip = () => page.evaluate(() => document.querySelector('.ssg-tooltip--visible')?.textContent ?? null);
  // 切れている文字のセルを作る(幅を縮める)。
  await openMenu(page, 'name');
  await menuItem(page, '列の幅…').click();
  await page.waitForSelector('.ssg-menu-width');
  await page.locator('.ssg-menu-width input').fill('60');
  await page.keyboard.press('Enter');
  await waitIdle(page, 300);
  await clickCell(page, 1, 'name');
  const text = await page.evaluate(() => document.querySelector('[data-row-index="1"] [data-ssg-col-key="name"]').textContent);
  await page.mouse.move(5, 5);
  await waitIdle(page, 200);
  check('移っただけでは出ない(マウスは外)', (await tip()) === null, await tip());
  await page.keyboard.press('Shift+F2');
  await waitIdle(page, 100);
  check('Shift+F2 で切れている文字の全文が出る', (await tip()) === text, { tip: await tip(), text });
  await page.keyboard.press('Escape');
  await waitIdle(page, 100);
  check('Escape で閉じ、アクティブセルはそのまま', (await tip()) === null && (await count_(page, '[data-ssg-has-active-cell]')) >= 1, await tip());
  await page.keyboard.press('Shift+F2');
  await waitIdle(page, 100);
  await page.keyboard.press('ArrowDown');
  await waitIdle(page, 200);
  check('ほかのセルへ移ると閉じる', (await tip()) === null, await tip());
  errorsOf('tooltip', pageErrors);
  await close();
});

// ── 行番号のメニューをキーで開く(Shift+Space で行を選び、Shift+F10) ──
await section('rowmenu', async () => {
  const { page, close, pageErrors } = await open('rowdrag', { query: 'n=60', viewport: { width: 1200, height: 700 } });
  await standardMenu(page);
  await waitIdle(page, 300);
  const menuBox = () => page.evaluate(() => {
    const el = document.querySelector('[role="menu"]');
    const box = el?.getBoundingClientRect();
    return box ? { left: Math.round(box.left), top: Math.round(box.top) } : null;
  });
  const headerBox = (row) => page.evaluate((index) => {
    const box = document.querySelector(`[data-row-index="${index}"] .ssg-row-header-cell`).getBoundingClientRect();
    return { left: Math.round(box.left), bottom: Math.round(box.bottom) };
  }, row);
  const labels = () => page.evaluate(() => [...document.querySelectorAll('[role="menu"] [role="menuitem"]')].map((el) => el.textContent));
  await clickCell(page, 2, 'name');
  await page.keyboard.press('Shift+F10');
  await waitIdle(page, 250);
  const cellLabels = await labels();
  check('セルを選んでいるときは今までどおりセルのメニュー', cellLabels.some((label) => label.includes('で絞り込む')), cellLabels);
  await page.keyboard.press('Escape');
  await waitIdle(page, 150);
  // 行番号の右クリックと同じ項目か。
  await page.locator('[data-row-index="2"] .ssg-row-header-cell').first().click({ button: 'right' });
  await waitIdle(page, 250);
  const pointerLabels = await labels();
  await page.keyboard.press('Escape');
  await clickCell(page, 2, 'name');
  await page.keyboard.press('Shift+Space');
  await waitIdle(page, 100);
  await page.keyboard.press('Shift+F10');
  await waitIdle(page, 250);
  const keyLabels = await labels();
  check('Shift+Space → Shift+F10 で、行番号の右クリックと同じ項目', keyLabels.length > 0 && JSON.stringify(keyLabels) === JSON.stringify(pointerLabels), { keyLabels, pointerLabels });
  check('絞り込みなどセルの項目は出ない', !keyLabels.some((label) => label.includes('で絞り込む')), keyLabels);
  const [menuAt, headerAt] = [await menuBox(), await headerBox(2)];
  check('行番号の左下に出る', Math.abs(menuAt.left - headerAt.left) <= 6 && Math.abs(menuAt.top - headerAt.bottom) <= 6, { menuAt, headerAt });
  check('先頭の項目にフォーカス', await page.evaluate(() => document.activeElement?.closest('[role="menu"]') !== null && document.activeElement?.getAttribute('role') === 'menuitem'));
  await page.screenshot({ path: `${OUT}/keyboard-moves-rowheadermenu-${FRAMEWORK}.png` });
  await page.keyboard.press('Escape');
  await waitIdle(page, 200);
  check('Escape で閉じて表へ戻る(行は選んだまま)', await page.evaluate(() => document.querySelector('[role="menu"]') === null && document.querySelector('.ssg-root').contains(document.activeElement) && window.__grid.getState !== undefined) && (await activeCell(page))?.row === 2, await activeCell(page));
  // キーだけで行を消す。
  const before = await ids(page, 60);
  await page.keyboard.press('ContextMenu');
  await waitIdle(page, 250);
  for (let i = 0; i < 20; i += 1) {
    if (await page.evaluate(() => document.activeElement?.textContent?.startsWith('行を削除') === true)) {
      break;
    }
    await page.keyboard.press('ArrowDown');
  }
  await page.keyboard.press('Enter');
  await waitIdle(page, 400);
  const after = await ids(page, 60);
  check('メニューキーで開いて、選んだ行だけを消せる', after.length === before.length - 1 && !after.includes(before[2]), { was: before.slice(0, 4), now: after.slice(0, 4) });
  errorsOf('rowmenu', pageErrors);
  await close();
});

// ツールパネルの「並び替え」のつまみ(⠿)も ↑ / ↓ で動く。
await section('sortpanel', async () => {
  const { page, close, pageErrors } = await open('');
  await page.evaluate(() => window.__grid.applyState({ sort: [{ columnKey: 'name', direction: 'asc' }, { columnKey: 'category', direction: 'desc' }] }));
  await waitIdle(page, 200);
  await page.evaluate(() => window.__grid.openFilterManager());
  await page.waitForSelector('.ssg-toolpanel-seg button');
  await page.locator('.ssg-toolpanel-seg button', { hasText: '並び替え' }).click();
  await waitIdle(page, 300);
  const sortKeys = () => page.evaluate(() => window.__grid.getState().sort.map((entry) => entry.columnKey).join());
  const focusedHandle = () => page.evaluate(() => [...document.querySelectorAll('.ssg-sort-handle')].indexOf(document.activeElement));
  for (let i = 0; i < 20 && (await focusedHandle()) !== 0; i += 1) {
    await page.keyboard.press('Tab');
  }
  check('Tab でつまみに届く', (await focusedHandle()) === 0, await focusedHandle());
  await page.keyboard.press('ArrowUp');
  await waitIdle(page, 100);
  check('先頭で ↑ は何もしない', (await sortKeys()) === 'name,category', await sortKeys());
  await page.keyboard.press('ArrowDown');
  await waitIdle(page, 200);
  check('↓ で優先順位が下がる', (await sortKeys()) === 'category,name', await sortKeys());
  check('フォーカスは同じ列のつまみに残る', (await focusedHandle()) === 1, await focusedHandle());
  check('結果を読み上げる', /優先順位 2 へ動かしました$/.test((await announced(page)) ?? ''), await announced(page));
  await page.keyboard.press('ArrowUp');
  await waitIdle(page, 200);
  check('続けて ↑ で戻る', (await sortKeys()) === 'name,category' && (await focusedHandle()) === 0, [await sortKeys(), await focusedHandle()]);
  errorsOf('sortpanel', pageErrors);
  await close();
});

// 押した瞬間ではなく離したときに動くか(WCAG 2.5.2)。押したまま外へずらして離せばやめられ、Enter / Space と、押下を伴わない
//   click()(読み上げソフトや音声入力の「押す」)でも動くこと。
await section('press', async () => {
  const { page, close, pageErrors } = await open('');
  const count = (selector) => page.locator(selector).count();
  const abort = async (locator) => {
    const box = await locator.boundingBox();
    const [x, y] = [box.x + box.width / 2, box.y + box.height / 2];
    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.mouse.move(x + 5, y + 300, { steps: 4 });
    await page.mouse.up();
    await waitIdle(page, 100);
  };
  const button = header(page, 'date').locator('.ssg-icon-btn');
  await header(page, 'date').hover();
  await abort(button);
  check('⋮: 押して外で離したら開かない', (await count('.ssg-menu-panel')) === 0);
  await header(page, 'date').hover();
  await button.click();
  await waitIdle(page, 100);
  check('⋮: 押して離すと開く', (await count('.ssg-menu-panel')) === 1);
  await button.click();
  await waitIdle(page, 200);
  check('⋮: もう一度押すと閉じたまま', (await count('.ssg-menu-panel')) === 0);
  await button.evaluate((el) => el.click());
  await waitIdle(page, 200);
  check('⋮: 押下を伴わない click() でも開く', (await count('.ssg-menu-panel')) === 1);

  await page.locator('.ssg-menu-panel [role="menuitem"]', { hasText: 'フィルター' }).first().click();
  await page.waitForSelector('.ssg-filter-popover input');
  await waitIdle(page, 200);
  const preset = page.locator('.ssg-filter-popover button', { hasText: '今月' }).first();
  const filtered = () => page.evaluate(() => window.__grid.getState().filters.columnFilters.date?.condition?.preset ?? null);
  const pressed = () => preset.evaluate((el) => `${el.getAttribute('aria-pressed')} ${el.className}`);
  const before = await pressed();
  const popoverOpen = async () => (await count('.ssg-filter-popover')) === 1;
  await abort(preset);
  check('列フィルターのボタン: 押して外で離したら何も変わらない', (await pressed()) === before && (await filtered()) === null && (await popoverOpen()), await pressed());
  const inInput = () => page.evaluate(() => document.activeElement?.tagName === 'INPUT');
  check('列フィルターのボタン: 押してもフォーカスは入力欄に残る', await inInput());
  await preset.click();
  await waitIdle(page, 100);
  const on = await pressed();
  check('列フィルターのボタン: 押して離すと動く', on !== before, on);
  await preset.focus();
  await page.keyboard.press('Enter');
  await waitIdle(page, 100);
  check('列フィルターのボタン: Enter で動く(1 回だけ)', (await pressed()) === before, await pressed());
  await page.keyboard.press('Space');
  await waitIdle(page, 100);
  check('列フィルターのボタン: Space で動く(1 回だけ)', (await pressed()) === on, await pressed());
  await preset.evaluate((el) => el.click());
  await waitIdle(page, 100);
  check('列フィルターのボタン: 押下を伴わない click() でも動く', (await pressed()) === before, await pressed());
  errorsOf('press', pageErrors);
  await close();
});

// 行のチェック(Space)・ツールパネルのつまみと位置・表に入った直後の名前。
await section('panel', async () => {
  const { page, close, pageErrors } = await open('basic', { viewport: { width: 1300, height: 700 } });
  await page.evaluate(() => window.__setProps({ enableRowSelection: true, ariaLabel: '在庫表' }));
  await waitIdle(page, 300);
  const shellName = await page.evaluate(() => {
    const shell = document.querySelector('.ssg-shell');
    const ids = (shell.getAttribute('aria-labelledby') ?? '').split(' ').filter(Boolean);
    const table = document.querySelector('[role="grid"], [role="treegrid"]');
    return {
      borrowed: ids.map((id) => document.getElementById(id)?.getAttribute('aria-label')).join(' '),
      table: table.getAttribute('aria-label'),
      labelled: document.querySelectorAll('.ssg-root [aria-label="' + table.getAttribute('aria-label') + '"]').length,
    };
  });
  check('フォーカスを受ける箱は表の名前を借りる(名前を書くのは表の 1 つだけ)', shellName.table !== null && shellName.borrowed === shellName.table && shellName.labelled === 1, shellName);

  const checkedRows = () => page.evaluate(() => window.__grid.getRowSelection().rowKeys.length);
  await clickCell(page, 1, 'name');
  await page.keyboard.press('Shift+Space');
  await page.keyboard.press('Space');
  await waitIdle(page, 100);
  check('Shift+Space の後の Space で行のチェックが付く', (await checkedRows()) === 1, await checkedRows());
  check('チェックの読み上げ', ((await announced(page)) ?? '').includes('チェックを付けました(チェックした行 1)'), await announced(page));
  await page.keyboard.press('Space');
  await waitIdle(page, 100);
  check('もう一度の Space で外れる', (await checkedRows()) === 0 && ((await announced(page)) ?? '').includes('チェックを外しました'), await announced(page));

  await page.evaluate(() => window.__grid.applyState({ sort: [{ columnKey: 'name', direction: 'asc' }, { columnKey: 'qty', direction: 'desc' }] }));
  await page.evaluate(() => window.__grid.openFilterManager());
  await page.locator('.ssg-toolpanel-seg button', { hasText: '列' }).first().click();
  await page.waitForSelector('.ssg-toolpanel [data-chooser-row]');
  await waitIdle(page, 250);
  const chooserOrder = () => page.evaluate(() => [...document.querySelectorAll('[data-chooser-row]')].map((el) => el.dataset.chooserRow));
  const focusedRow = () => page.evaluate(() => document.activeElement?.closest('[data-chooser-row]')?.getAttribute('data-chooser-row') ?? null);
  const order = await chooserOrder();
  const moved = 'name';
  await page.locator(`[data-chooser-row="${moved}"] .ssg-chooser-handle`).focus();
  await page.keyboard.press('ArrowDown');
  await waitIdle(page, 200);
  const after = await chooserOrder();
  check('「列」のつまみは ↓ で 1 つ下へ', after.indexOf(moved) === order.indexOf(moved) + 1, { order: order.slice(0, 6), after: after.slice(0, 6) });
  check('「列」のつまみ: フォーカスは同じ列に残る', (await focusedRow()) === moved, await focusedRow());
  await page.keyboard.press('ArrowUp');
  await waitIdle(page, 200);
  check('「列」のつまみは ↑ で戻る', JSON.stringify(await chooserOrder()) === JSON.stringify(order), (await chooserOrder()).slice(0, 6));

  const panelLeft = () => page.evaluate(() => Math.round(document.querySelector('.ssg-toolpanel').getBoundingClientRect().left));
  const left = await panelLeft();
  await page.locator('.ssg-toolpanel-move').click();
  await waitIdle(page, 250);
  const aside = await panelLeft();
  check('⇄ で画面の反対側へ動く', Math.abs(aside - left) > 200, { left, aside });
  await page.locator('.ssg-toolpanel-move').focus();
  await page.keyboard.press(aside < left ? 'ArrowRight' : 'ArrowLeft');
  await waitIdle(page, 150);
  const nudged = await panelLeft();
  check('⇄ の矢印キーで少しずつ動く', nudged !== aside && Math.abs(nudged - aside) < 100, { aside, nudged });

  await page.locator('.ssg-toolpanel-seg button', { hasText: '並び替え' }).first().click();
  await page.waitForSelector('.ssg-toolpanel [data-sort-level]');
  const sortKeys = () => page.evaluate(() => window.__grid.getState().sort.map((level) => level.columnKey).join(','));
  await page.locator('.ssg-sort-handle').first().focus();
  await page.keyboard.press('ArrowDown');
  await waitIdle(page, 200);
  check('「並び替え」のつまみは ↓ で優先順位が下がる', (await sortKeys()) === 'qty,name', await sortKeys());
  const level = () => page.evaluate(() => [...document.querySelectorAll('[data-sort-level]')].findIndex((el) => el.contains(document.activeElement)));
  check('「並び替え」のつまみ: フォーカスは動いた段に残る', (await level()) === 1, await level());
  errorsOf('panel', pageErrors);
  await close();
});

summary();