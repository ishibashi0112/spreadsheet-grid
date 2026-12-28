// 使い方: node check.mjs <build.mjs の出力先> [port]。後から読むファイルを止めた状態で操作し、届く前と届いた後を確かめる。
import { existsSync, readFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { createRequire } from 'node:module';

const { chromium } = createRequire(import.meta.url)('playwright');
const [, , dir, port = '5198'] = process.argv;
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
const check = (name, ok, detail) => {
  if (ok) pass += 1; else fail += 1;
  console.log(`${ok ? 'PASS' : 'FAIL'} ${name}${ok ? '' : ` :: ${JSON.stringify(detail)}`}`);
};

// mode: 'hold' = release() まで後から読むファイルを止める / 'abort' = 読めない / 'free' = そのまま
const open = async (scene, mode = 'hold') => {
  const page = await browser.newPage({ viewport: { width: 1200, height: 800 } });
  page.setDefaultTimeout(5000);
  const state = { mode, errors: [], loads: 0 };
  let release;
  const gate = new Promise((resolve) => { release = resolve; });
  page.on('pageerror', (error) => state.errors.push(error.message));
  page.on('console', (message) => message.type() === 'error' && state.errors.push(message.text()));
  page.on('load', () => { state.loads += 1; });
  await page.addInitScript(() => {
    window.shift = 0;
    new PerformanceObserver((list) => {
      for (const entry of list.getEntries()) window.shift += entry.value;
    }).observe({ type: 'layout-shift', buffered: true });
    window.keys = [];
    window.addEventListener('keydown', (e) => e.ctrlKey && e.key !== 'Control' && window.keys.push([e.key, e.defaultPrevented]));
  });
  await page.route('**/*.js', async (route) => {
    if (first.has(route.request().url().split('/').pop())) return route.continue();
    if (state.mode === 'abort') return route.abort();
    if (state.mode === 'hold') await gate;
    return route.continue().catch(() => {});
  });
  await page.goto(`http://localhost:${port}/?s=${scene}`);
  await page.waitForSelector('.ssg-root');
  const wait = (ms) => page.waitForTimeout(ms);
  return {
    page, state, wait,
    release: async () => { release(); await wait(900); },
    cell: (text, id = 'a') => page.locator(`#${id} .ssg-body-cell`).filter({ hasText: new RegExp(`^${text}$`) }).first(),
    menu: () => page.locator('[role^="menuitem"]').count(),
    pressMenu: async (id = 'a') => {
      await page.locator(`#${id} .ssg-header-cell`).filter({ hasText: '名前' }).hover();
      await page.locator(`#${id} [aria-label="名前 の列メニュー"]`).click();
    },
    value: (index, key, id = 'a') => page.evaluate(([i, k, t]) => window.app[t].rows[i][k], [index, key, id]),
    boxes: () => page.evaluate(() => [...document.querySelectorAll('.ssg-header-cell, .ssg-header-cell button, .ssg-header-grip, .ssg-bar button, .ssg-bar input, .ssg-body-cell')]
      .map((el) => { const b = el.getBoundingClientRect(); return [b.left, b.top, b.width, b.height].map(Math.round).join(); })),
    end: async (name) => { check(`${name}: エラーなし`, state.errors.length === 0, state.errors); await page.close(); },
  };
};
// この台本は Chromium の Ctrl+R(読み直し)を CDP のキーでは起こせないので、「止めたか」は defaultPrevented で見る。

{
  const t = await open('order');
  await t.page.waitForSelector('.ssg-body-cell');
  await t.wait(800); // 行のフェードインが終わるまで
  await t.cell('品目 1').click();
  await t.wait(300);
  for (const key of ['Control+r', 'Control+d', 'Control+;']) await t.page.keyboard.press(key);
  await t.wait(200);
  const keys = await t.page.evaluate(() => window.keys);
  check('届く前: Ctrl+R / Ctrl+D / Ctrl+; をブラウザの動きにしない', keys.length === 3 && keys.every(([, prevented]) => prevented) && t.state.loads === 1, keys);
  check('届く前: 値を変えない', (await t.value(1, 'name')) === '品目 1');
  check('届く前: 書き出せる', (await t.page.evaluate(() => window.app.a.handle().getExportData().rows.length)) === 1000);
  const before = await t.boxes();
  const shift = await t.page.evaluate(() => window.shift);
  await t.release();
  const after = await t.boxes();
  check('届く前と後で、見出し・ボタン・セルの位置と数が同じ', JSON.stringify(before) === JSON.stringify(after), [before.length, after.length]);
  check('届いても画面がずれない', (await t.page.evaluate(() => window.shift)) === shift, [shift, await t.page.evaluate(() => window.shift)]);
  await t.cell('品目 1').click();
  await t.page.keyboard.press('Shift+ArrowDown');
  await t.page.keyboard.press('Control+d');
  await t.wait(200);
  check('届いた後: Ctrl+D が効く', (await t.value(2, 'name')) === '品目 1', await t.value(2, 'name'));
  await t.page.keyboard.press('Control+z');
  await t.wait(200);
  check('届いた後: 元に戻せる', (await t.value(2, 'name')) === '品目 2');
  await t.cell('7').click();
  await t.cell('26').click({ modifiers: ['Shift'] });
  await t.wait(400);
  check('届いた後: 選んだ範囲の集計が出る', /合計/.test(await t.page.locator('#a .ssg-bar--bottom').innerText()));
  await t.cell('品目 3').click();
  await t.cell('品目 5').click({ modifiers: ['Control'] });
  check('届いた後: 範囲を足せる', (await t.page.evaluate(() => window.app.a.handle().getSelectionRanges().length)) === 2);
  await t.pressMenu();
  await t.page.getByRole('menuitem', { name: /フィルター/ }).first().click();
  await t.wait(500);
  await t.page.keyboard.type('品目 99');
  await t.page.keyboard.press('Enter');
  await t.wait(500);
  check('届いた後: 列のメニューから絞れる', (await t.page.evaluate(() => window.app.a.handle().getRowCounts().shown)) === 11, await t.page.evaluate(() => window.app.a.handle().getRowCounts()));
  await t.page.keyboard.press('Escape');
  await t.page.locator('#a .ssg-header-cell').filter({ hasText: '名前' }).hover();
  await t.wait(200);
  const grip = await t.page.locator('#a .ssg-header-grip').first().boundingBox();
  await t.page.mouse.move(grip.x + 3, grip.y + 5);
  await t.page.mouse.down();
  await t.page.mouse.move(grip.x + 200, grip.y + 5, { steps: 8 });
  await t.page.mouse.up();
  await t.wait(400);
  const order = await t.page.evaluate(() => window.app.a.columns.slice(0, 2).map((c) => c.key));
  check('届いた後: 列を並べ替えられる', order[0] === 'qty' && order[1] === 'name', order);
  await t.end('ふつうの表');
}
{
  const t = await open('order');
  await t.page.waitForSelector('.ssg-body-cell');
  await t.pressMenu();
  await t.wait(200);
  const early = await t.menu();
  await t.release();
  check('届く前に押した列のメニューは、届いたら開く', early === 0 && (await t.menu()) > 0, early);
  await t.end('列のメニュー');
}
{
  const t = await open('order');
  await t.page.waitForSelector('.ssg-body-cell');
  await t.pressMenu();
  await t.cell('品目 2').click();
  await t.release();
  check('押した後に別のセルを押したら、届いても開かない', (await t.menu()) === 0);
  await t.end('取り消し');
}
{
  const t = await open('order');
  await t.page.waitForSelector('.ssg-body-cell');
  await t.cell('品目 2').dblclick();
  await t.wait(200);
  await t.release();
  await t.page.keyboard.press('Control+a');
  await t.page.keyboard.type('打ちかけ');
  await t.page.keyboard.press('Enter');
  await t.wait(300);
  check('届く途中に始めた編集が、届いた後も続いて確定できる', (await t.value(2, 'name')) === '打ちかけ', await t.value(2, 'name'));
  await t.end('編集');
}
{
  const t = await open('two');
  await t.page.waitForSelector('#b .ssg-body-cell');
  await t.cell('部品 1', 'b').click();
  await t.page.keyboard.press('Control+r');
  const keys = await t.page.evaluate(() => window.keys);
  check('2 つ目の表でも、届く前の Ctrl+R をブラウザの動きにしない', keys.length === 1 && keys[0][1] && t.state.loads === 1, keys);
  await t.pressMenu('b');
  await t.release();
  check('2 つ目の表で押したメニューは、届いたら 1 つだけ開く', (await t.page.locator('.ssg-menu-panel').count()) === 1, await t.page.locator('.ssg-menu-panel').count());
  await t.end('2 つの表');
}
{
  const t = await open('filtered');
  await t.wait(500);
  check('初めから絞り込みのある表は、届くまで絞り込む前の行を見せない', !(await t.page.locator('#a').innerText()).includes('品目 1'));
  await t.release();
  const counts = await t.page.evaluate(() => window.app.a.handle().getRowCounts());
  check('初めから絞り込みのある表は、届いたら絞り込んだ行だけ', counts.shown === 11 && !counts.loading, counts);
  await t.end('初めから絞り込み');
}
{
  const t = await open('autosize');
  await t.release();
  await t.page.waitForSelector('.ssg-body-cell');
  check('autoSizeColumns の表は、描いた後に幅が変わらない', (await t.page.evaluate(() => window.shift)) === 0, await t.page.evaluate(() => window.shift));
  await t.end('自動調整');
}
{
  const t = await open('order', 'abort');
  await t.page.waitForSelector('.ssg-body-cell');
  await t.wait(2500);
  const failed = await t.page.evaluate(() => window.loadErrors?.length ?? 0);
  check('読めなかったら onFeatureLoadError に知らせ、行は見える', failed > 0 && (await t.cell('品目 1').count()) === 1, failed);
  check('読めなかった機能のボタンは出さない', (await t.page.locator('#a [aria-label="名前 の列メニュー"]').count()) === 0);
  await t.cell('品目 1').click();
  await t.page.keyboard.press('Control+r');
  check('読めなかったときの Ctrl+R はブラウザに任せる', (await t.page.evaluate(() => window.keys[0]?.[1])) === false || t.state.loads === 2);
  await t.page.close();
}
console.log(`PASS ${pass} / FAIL ${fail}`);
await browser.close();
server.close();
process.exit(fail === 0 ? 0 : 1);