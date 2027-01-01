// 使い方: node check.mjs <build.mjs の出力先> [port]。後から読むファイルを止めたまま受注の画面を操作し、届いた後の値を確かめる。
import { existsSync, readFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { createRequire } from 'node:module';

const { chromium } = createRequire(import.meta.url)('playwright');
const [, , dir, port = '5196'] = process.argv;
const TYPES = { js: 'text/javascript', css: 'text/css', html: 'text/html', json: 'application/json' };
const server = createServer((req, res) => {
  const name = req.url.split('?')[0].slice(1) || 'index.html';
  if (!existsSync(`${dir}/${name}`)) { res.statusCode = 404; res.end(); return; }
  res.setHeader('content-type', TYPES[name.split('.').pop()] ?? 'text/plain');
  res.end(readFileSync(`${dir}/${name}`));
}).listen(Number(port));
const first = new Set(JSON.parse(readFileSync(`${dir}/first.json`, 'utf8')));
const browser = await chromium.launch();
let pass = 0;
let fail = 0;
// 表へ打つ文字は英字にする(Playwright の type は日本語の文字にキーのイベントを出さず、編集が始まらないため)。
const check = (name, ok, detail) => {
  if (ok) pass += 1; else fail += 1;
  console.log(`${ok ? 'PASS' : 'FAIL'} ${name}${ok ? '' : ` :: ${JSON.stringify(detail)}`}`);
};
const open = async (mode = 'hold') => {
  const context = await browser.newContext({ viewport: { width: 1100, height: 700 }, permissions: ['clipboard-read', 'clipboard-write'] });
  const page = await context.newPage();
  page.setDefaultTimeout(5000);
  const state = { mode, errors: [] };
  let release;
  const gate = new Promise((resolve) => { release = resolve; });
  page.on('pageerror', (error) => state.errors.push(error.message));
  page.on('console', (message) => message.type() === 'error' && state.errors.push(message.text()));
  await page.route('**/*.js', async (route) => {
    if (first.has(route.request().url().split('/').pop())) return route.continue();
    if (state.mode === 'abort') return route.abort();
    if (state.mode === 'hold') await gate;
    return route.continue().catch(() => {});
  });
  await page.goto(`http://localhost:${port}/`);
  await page.waitForSelector('.ssg-body-cell');
  return {
    page, state, keys: page.keyboard,
    wait: (ms) => page.waitForTimeout(ms),
    release: async () => { release(); await page.waitForTimeout(1200); },
    cell: (row, key) => page.locator(`.ssg-body-row[data-row-index="${row}"] .ssg-body-cell[data-ssg-col-key="${key}"]`).first(),
    row: (index) => page.evaluate((i) => window.app.rows[i], index),
    focus: () => page.evaluate(() => document.activeElement.id || document.activeElement.className),
    end: async (name) => { check(`${name}: エラーなし`, state.errors.length === 0, state.errors); await context.close(); },
  };
};

{
  const t = await open();
  await t.cell(0, 'qty').click();
  for (const key of ['1', '2', 'Enter', '3', '4', 'Enter']) await t.keys.press(key);
  await t.cell(3, 'done').click();
  await t.release();
  const [a, b, c] = [await t.row(0), await t.row(1), await t.row(2)];
  check('数量を続けて打つと、数で入る', a.qty === 12 && b.qty === 34 && c.qty === 102, [a.qty, b.qty, c.qty]);
  await t.end('数量');
}
{
  const t = await open();
  await t.cell(1, 'state').dblclick();
  await t.release();
  check('選ぶ欄は、届いたら一覧が開く', (await t.page.locator('[role="option"]').count()) === 3, await t.page.locator('[role="option"]').count());
  await t.keys.press('ArrowDown');
  await t.keys.press('Enter');
  await t.wait(300);
  check('選んだ値が入る', (await t.row(1)).state === '手配中', await t.row(1));
  await t.end('選ぶ欄');
}
{
  const t = await open();
  await t.cell(2, 'due').click();
  await t.keys.type('2026/12/24');
  await t.keys.press('Enter');
  await t.release();
  check('納期を打つと、日付で入る', (await t.row(2)).due === '2026-12-24', await t.row(2));
  await t.end('納期');
}
{
  const t = await open();
  await t.cell(0, 'item').click();
  await t.keys.type('neji');
  await t.page.click('#memo');
  await t.keys.type('急ぎ');
  await t.release();
  check('表の外の欄へ移っても、打ちかけを確定する', (await t.row(0)).item === 'neji', await t.row(0));
  check('外の欄の文字とフォーカスはそのまま', (await t.page.inputValue('#memo')) === '急ぎ' && (await t.focus()) === 'memo', [await t.page.inputValue('#memo'), await t.focus()]);
  await t.end('外の欄');
}
{
  const t = await open();
  await t.cell(0, 'item').click();
  await t.keys.type('bolt');
  await t.page.evaluate(() => window.app.prepend());
  await t.release();
  await t.keys.press('Enter');
  await t.wait(300);
  const [added, target] = [await t.row(0), await t.row(1)];
  check('待つ間に上へ行が増えても、打った行に入る', added.item === '追加の行' && target.id === 'R0' && target.item === 'bolt', [added, target]);
  await t.end('行が増える');
}
{
  const t = await open();
  await t.cell(1, 'item').click();
  await t.cell(2, 'qty').click({ modifiers: ['Shift'] });
  await t.keys.press('Control+c');
  await t.cell(6, 'item').click();
  await t.keys.press('Control+v');
  await t.cell(4, 'item').click();
  await t.keys.press('Control+x');
  await t.cell(9, 'item').click();
  await t.keys.press('Control+v');
  await t.release();
  const rows = await t.page.evaluate(() => window.app.rows.slice(0, 11).map((r) => [r.item, r.qty]));
  check('範囲のコピーと貼り付け', rows[6][0] === '品目 1' && rows[6][1] === 101 && rows[7][0] === '品目 2' && rows[7][1] === 102, rows);
  check('続けた切り取りと貼り付け', rows[9][0] === '品目 4' && rows[4][0] === '', rows);
  await t.cell(9, 'item').click();
  await t.keys.press('Control+z');
  await t.keys.press('Control+z');
  await t.wait(300);
  check('元に戻せる', (await t.row(6)).item === '品目 6' && (await t.row(4)).item === '品目 4', [await t.row(6), await t.row(4)]);
  await t.end('コピー');
}
{
  const t = await open('abort');
  await t.wait(2500);
  const info = await t.page.evaluate(() => window.loadErrors.map((e) => [e.features, e.locked]));
  check('読めなかったら名前を知らせ、読み取り専用にする', info.flatMap(([f]) => f).includes('cellEditor') && info.flatMap(([f]) => f).includes('clipboard') && info.some(([, locked]) => locked), info);
  await t.cell(0, 'item').dblclick();
  await t.keys.type('Z');
  await t.wait(200);
  check('読めない間は値を変えない', (await t.row(0)).item === '品目 0');
  t.state.mode = 'free';
  await t.page.evaluate(() => window.loadErrors.forEach((e) => e.retry()));
  await t.wait(1500);
  await t.cell(0, 'item').click();
  await t.keys.type('again');
  await t.keys.press('Enter');
  await t.wait(300);
  check('retry() で読めたら編集できる', (await t.row(0)).item === 'again', await t.row(0));
  await t.page.context().close();
}
console.log(`PASS ${pass} / FAIL ${fail}`);
await browser.close();
server.close();
process.exit(fail === 0 ? 0 : 1);