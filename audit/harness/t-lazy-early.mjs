// 入口 /lazy のコピーと貼り付け・エディタの画面(2027-01-01): 部品が届く前の早い操作を取りこぼさず、届いた後に同じ順で効くか。
//   SSG_AUDIT_LAZY=1 のサーバーだけの台本(部品を止めておく口 = slowParts.ts)。ほかのモードでは全体を飛ばす。
import { BASE, BROWSER, SUPPORTS, open, check, skip, summary, unexpectedPageErrors, cell, cellText, waitIdle, pasteText, rows } from './pw.mjs';

if (process.env.SSG_AUDIT_LAZY !== '1') {
  skip('lazy-early: 早い操作の確認すべて', 'SSG_AUDIT_LAZY=1 のサーバーだけ');
  summary();
  process.exit(0);
}

const parts = (mode) => fetch(`${BASE}__parts?mode=${mode}`);
const start = async (mode = 'hold') => {
  await parts(mode);
  const opened = await open('basic', { loadStrategy: 'eager' });
  // 行が描かれて押せるようになるまで待つ。
  await opened.page.waitForSelector('.ssg-body-row[data-row-index="0"]');
  return opened;
};
const editors = (page) => page.evaluate(() => document.querySelectorAll('.ssg-cell-editor-layer input, .ssg-cell-editor input, .ssg-root input.ssg-cell-editor').length);
const focused = (page) => page.evaluate(() => `${document.activeElement?.tagName}.${document.activeElement?.className}`);
const rowAt = async (page, index) => (await rows(page))[index];
// 届いてから入れ直しが終わるまで。
const arrive = async (page) => {
  await parts('pass');
  await waitIdle(page, 2000);
};
const active = (page) => page.evaluate(() => window.__grid.getActiveCell());
const noErrors = (label, pageErrors, expected) =>
  check(`${label}: エラーなし`, unexpectedPageErrors(pageErrors, expected).length === 0, pageErrors);

// ---------- ダブルクリック → すぐ打つ → 確定 ----------
{
  const label = 'lazy-early(ダブルクリック)';
  const { page, pageErrors, close } = await start();
  const before = await rowAt(page, 0);
  await cell(page, 0, 'name').dblclick();
  check(`${label}: 届く前はエディタの入力欄がまだ無い`, !/^INPUT/.test(await focused(page)), await focused(page));
  await page.keyboard.type('XY');
  await page.keyboard.press('Enter');
  check(`${label}: 届く前は値を変えない`, (await rowAt(page, 0)).name === before.name);
  await arrive(page);
  const after = await rowAt(page, 0);
  check(`${label}: 届いたら打った文字を足して確定する`, after.name.includes('XY') && after.name.length === before.name.length + 2, [before.name, after.name]);
  check(`${label}: Enter で下のセルへ移る`, (await active(page))?.row === 1, await active(page));
  check(`${label}: 入力欄は閉じている`, (await editors(page)) === 0 && !/^INPUT/.test(await focused(page)), await focused(page));
  await page.keyboard.press('Control+z');
  await waitIdle(page);
  check(`${label}: 元に戻すは 1 回で前の値`, (await rowAt(page, 0)).name === before.name, (await rowAt(page, 0)).name);
  noErrors(label, pageErrors);
  await close();
}

// ---------- 打ち始め → Enter → 次のセルも続けて打つ ----------
{
  const label = 'lazy-early(続けて打つ)';
  const { page, pageErrors, close } = await start();
  const before = await rows(page);
  await cell(page, 0, 'name').click();
  await page.keyboard.type('abc');
  await page.keyboard.press('Enter');
  await page.keyboard.type('def');
  await page.keyboard.press('Enter');
  await page.keyboard.type('gx');
  await page.keyboard.press('Backspace');
  await page.keyboard.press('Tab');
  await page.keyboard.type('12');
  await page.keyboard.press('Enter');
  await arrive(page);
  const after = await rows(page);
  check(`${label}: 打った順に 3 行と隣の列へ入る`, after[0].name === 'abc' && after[1].name === 'def' && after[2].name === 'g' && after[2].qty === 12, after.slice(0, 4).map((r) => [r.name, r.qty]));
  check(`${label}: ほかの行は変わらない`, after.slice(3).every((r, i) => r.name === before[i + 3].name && r.qty === before[i + 3].qty) && after[0].qty === before[0].qty && after[1].qty === before[1].qty);
  noErrors(label, pageErrors);
  await close();
}

// ---------- 日付の列(日付のエディタの機能も後から届く) ----------
{
  const label = 'lazy-early(日付の列)';
  const { page, pageErrors, close } = await start();
  await page.evaluate(() =>
    window.__setColumns((cols) => cols.map((col) => (col.key === 'date' ? { ...col, editable: true, editor: { type: 'date' } } : col))),
  );
  await waitIdle(page);
  await cell(page, 1, 'date').click();
  await page.keyboard.type('2027/3/4');
  await page.keyboard.press('Enter');
  await page.keyboard.type('2027/5/6');
  await page.keyboard.press('Enter');
  await arrive(page);
  const after = await rows(page);
  check(`${label}: 届く前に打った日付が、続けて打った次の行の分も入る`, after[1].date === '2027-03-04' && after[2].date === '2027-05-06', [after[1].date, after[2].date]);
  noErrors(label, pageErrors);
  await close();
}

// ---------- 取り消し・ほかのセルを押す ----------
{
  const label = 'lazy-early(取り消し)';
  const { page, pageErrors, close } = await start();
  const before = await rows(page);
  await cell(page, 0, 'name').click();
  await page.keyboard.type('zzz');
  await page.keyboard.press('Escape');
  await cell(page, 2, 'name').dblclick();
  await cell(page, 4, 'name').click();
  check(`${label}: 何も打っていなければ、押したセルへ移る`, (await active(page))?.row === 4, await active(page));
  await arrive(page);
  const after = await rows(page);
  check(`${label}: 値は変わらず、届いた後に入力欄も開かない`, after.every((r, i) => r.name === before[i].name) && !/^INPUT/.test(await focused(page)), await focused(page));
  await page.keyboard.press('F2');
  await waitIdle(page);
  check(`${label}: 届いた後はすぐ開く`, /^INPUT/.test(await focused(page)), await focused(page));
  noErrors(label, pageErrors);
  await close();
}

// ---------- 貼り付けと、コピーに続く貼り付け ----------
{
  const label = 'lazy-early(コピーと貼り付け)';
  const { page, pageErrors, close } = await start();
  const before = await rows(page);
  await cell(page, 1, 'name').click();
  await pasteText(page, 'P1\nP2');
  await cell(page, 6, 'name').click();
  check(`${label}: 届く前は値を変えない`, (await rowAt(page, 1)).name === before[1].name);
  await arrive(page);
  const after = await rows(page);
  check(`${label}: 押したときに選んでいたセルへ貼る`, after[1].name === 'P1' && after[2].name === 'P2' && after[6].name === before[6].name, after.slice(0, 7).map((r) => r.name));
  noErrors(label, pageErrors);
  await close();
}
if (SUPPORTS.clipboardSeed) {
  const label = 'lazy-early(本物の Ctrl+C / Ctrl+V)';
  const { page, pageErrors, close } = await start();
  const before = await rows(page);
  await page.evaluate(() => navigator.clipboard.writeText('前の文字'));
  await cell(page, 3, 'name').click();
  await page.keyboard.press('Control+c');
  await cell(page, 5, 'name').click();
  await page.keyboard.press('Control+v');
  await arrive(page);
  check(`${label}: コピーした値を貼る(前のクリップボードの文字ではない)`, (await rowAt(page, 5)).name === before[3].name, (await rowAt(page, 5)).name);
  check(`${label}: クリップボードにもコピーした値`, (await page.evaluate(() => navigator.clipboard.readText())).trim() === String(before[3].name));
  noErrors(label, pageErrors);
  await close();
} else {
  skip('lazy-early(本物の Ctrl+C / Ctrl+V)', `${BROWSER} ではテストからクリップボードへ書けない`);
}

// ---------- 読めなかったとき ----------
{
  const label = 'lazy-early(読めない)';
  const { page, pageErrors, close } = await start('fail');
  const before = await rows(page);
  await cell(page, 0, 'name').dblclick();
  await page.keyboard.type('Q');
  await waitIdle(page, 4000);
  await cell(page, 1, 'name').click();
  await pasteText(page, 'PP');
  await cell(page, 2, 'name').dblclick();
  await page.keyboard.type('R');
  await waitIdle(page, 500);
  const after = await rows(page);
  check(`${label}: 表は残り、値は変わらない`, (await cellText(page, 0, 'name')) !== undefined && after.every((r, i) => r.name === before[i].name), after.slice(0, 3).map((r) => r.name));
  check(`${label}: 別のセルを選べる`, (await active(page))?.row === 2, await active(page));
  await close();
}

await parts('pass');
summary();