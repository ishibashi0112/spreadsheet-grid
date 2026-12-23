// 使い方: npm run build && npx vite preview --port 5303 を動かしてから node check.cjs
const { chromium } = require('playwright');
const BASE = process.env.BASE || 'http://localhost:5303/';
const MSG = 'Text cannot replace this value';
let pass = 0, total = 0;
const eq = (name, got, want) => {
  total++;
  const g = JSON.stringify(got), w = JSON.stringify(want);
  if (g === w) { pass++; if (process.env.V) console.log('ok  ', name); } else console.log('FAIL', name, '\n   got ', g, '\n   want', w);
};
const P = { title: 2, owner: 3, lead: 4, note: 5, memo: 6, due: 7, tags: 8, qty: 9 };
const errors = [];
let browser, ctx;
async function open(view, C = P) {
  const page = await ctx.newPage();
  page.on('pageerror', (e) => errors.push(view + ': ' + e.message));
  page.on('console', (m) => { if (m.type() === 'error' || (m.type() === 'warning')) errors.push(view + ': ' + m.text()); });
  await page.goto(`${BASE}?${Math.random()}#${view}`);
  await page.waitForSelector('.ssg-body-row');
  const g = {
    page,
    cell: (row, col) => page.locator(`.ssg-body-row[data-pane="center"][data-row-key="${row}"] [role="gridcell"][aria-colindex="${C[col]}"]`),
    click: (row, col, o) => g.cell(row, col).click(o),
    key: async (k) => { await page.keyboard.press(k); await page.waitForTimeout(60); },
    type: async (t) => { await page.keyboard.type(t); await page.waitForTimeout(30); },
    rows: () => page.evaluate(() => JSON.parse(JSON.stringify(window.probe.rows()))),
    val: async (row, col) => (await g.rows()).find((r) => r.id === row)[col],
    text: async (row, col) => (await g.cell(row, col).innerText()).trim(),
    skipped: () => page.evaluate(() => window.probe.skipped.splice(0)),
    changes: () => page.evaluate(() => window.probe.changes),
    clip: () => page.evaluate(() => navigator.clipboard.readText()),
    copy: async (row, col) => { await g.click(row, col); await g.key('Control+c'); return g.clip(); },
    paste: async (row, col, text) => {
      if (text !== undefined) await page.evaluate((t) => navigator.clipboard.writeText(t), text);
      await g.click(row, col); await g.key('Control+v'); await page.waitForTimeout(60);
    },
    range: async (r1, c1, r2, c2) => { await g.click(r1, c1); await g.click(r2, c2, { modifiers: ['Shift'] }); },
    msg: () => page.getByText(MSG).first().isVisible().catch(() => false),
    order: () => page.evaluate(() => [...document.querySelectorAll('.ssg-body-row[data-pane="center"]')].map((r) => [+r.getAttribute('aria-rowindex'), +r.dataset.rowKey]).sort((a, b) => a[0] - b[0]).map((x) => x[1])),
    fill: async (row, col) => {
      const h = await page.locator('.ssg-fill-handle').boundingBox(), t = await g.cell(row, col).boundingBox();
      await page.mouse.move(h.x + h.width / 2, h.y + h.height / 2); await page.mouse.down();
      await page.mouse.move(t.x + t.width / 2, t.y + t.height / 2, { steps: 6 }); await page.mouse.up(); await page.waitForTimeout(80);
    },
    grid: (fn, arg) => page.evaluate(`(${fn})(window.probe.grid, ${JSON.stringify(arg ?? null)})`),
  };
  return g;
}
const scenarios = {
  async choose() {
    const g = await open('choose', { title: 2, owner: 3 });
    const sato = { id: 2, name: 'Sato' }, tanaka = { id: 1, name: 'Tanaka' }, aoki = { id: 3, name: 'Aoki' };
    eq('画面は名前', [await g.text(101, 'owner'), await g.text(102, 'owner')], ['Sato', '']);
    eq('コピーは名前', await g.copy(101, 'owner'), 'Sato');
    await g.paste(102, 'owner'); eq('コピー → 貼り付けでオブジェクト', await g.val(102, 'owner'), sato);
    await g.paste(102, 'owner', '3'); eq('id の貼り付け', await g.val(102, 'owner'), aoki);
    await g.paste(102, 'owner', 'Nobody'); eq('知らない名前はそのまま', await g.val(102, 'owner'), aoki);
    await g.key('Delete'); eq('Delete は null', await g.val(102, 'owner'), null);
    await g.key('Control+z'); eq('元に戻す', await g.val(102, 'owner'), aoki);
    await g.key('Control+y'); eq('やり直す', await g.val(102, 'owner'), null);
    await g.range(103, 'owner', 104, 'owner'); await g.key('Control+d'); eq('Ctrl+D', await g.val(104, 'owner'), tanaka);
    await g.click(102, 'owner'); await g.key('Enter'); await g.type('Ao'); await g.key('Enter');
    eq('エディタで選ぶ', await g.val(102, 'owner'), aoki);
    await g.click(105, 'title'); await g.click(105, 'owner', { modifiers: ['Shift'] }); await g.key('Control+r');
    eq('Ctrl+R は名前を読んでオブジェクト', await g.val(105, 'owner'), sato);
    await g.click(101, 'title'); await g.type('Tanaka'); await g.key('Enter');
    await g.range(101, 'title', 101, 'owner'); await g.key('Control+r'); eq('Ctrl+R 別の人', await g.val(101, 'owner'), tanaka);
    const search = g.page.locator('.ssg-root input').first();
    await search.fill('Aoki'); await g.page.waitForTimeout(350);
    eq('上の検索(globalFilterMatch="both")は名前でも探す', await g.order(), [102]);
    await search.fill(''); await g.page.waitForTimeout(350);
    await g.click(101, 'owner'); await g.key('Alt+ArrowDown'); await g.page.waitForTimeout(200);
    await g.page.getByText('フィルターを管理').click(); await g.page.waitForTimeout(400);
    eq('所見: ガイドのコードのままで Owner を絞り込める', await g.page.locator('option', { hasText: 'Owner' }).count(), 1);
    await g.page.close();
  },
  async byName() {
    const g = await open('name', { title: 2, owner: 3 });
    await g.paste(102, 'owner', ' Aoki '); eq('名前の貼り付け', await g.val(102, 'owner'), { id: 3, name: 'Aoki' });
    await g.paste(102, 'owner', 'Nobody'); eq('知らない名前は断る', await g.val(102, 'owner'), { id: 3, name: 'Aoki' });
    eq('onPasteSkipped に検査の文', (await g.skipped()).map((s) => [s.reason, s.message]), [['invalid', 'This name is not registered']]);
    await g.click(102, 'owner'); await g.type('Zed'); await g.key('Enter'); eq('エディタでも断る', await g.val(102, 'owner'), { id: 3, name: 'Aoki' });
    await g.key('Escape'); await g.click(101, 'owner'); await g.key('Delete'); eq('Delete', await g.val(101, 'owner'), null);
    eq('コピーは名前', await g.copy(103, 'owner'), 'Tanaka');
    await g.page.close();
  },
  async display() {
    const g = await open('display', { title: 2, owner: 3 });
    eq('名前', await g.text(103, 'owner'), 'Tanaka');
    await g.paste(103, 'owner', 'x'); eq('編集できない', [await g.val(103, 'owner'), (await g.skipped()).map((s) => s.reason)], [{ id: 1, name: 'Tanaka' }, ['readOnly']]);
    await g.grid((grid) => grid.applyState({ sort: [{ columnKey: 'owner', direction: 'asc' }] }));
    await g.page.waitForTimeout(100); eq('名前で並ぶ', await g.order(), [104, 101, 105, 103, 102]);
    await g.page.close();
  },
};
// getValue / setValue の無い表(signal と store の両方)
const plain = (view) => async () => {
  const n = (s) => `[${view}] ${s}`;
  let g = await open(view);
  const init = await g.rows();
  const objs = async () => (await g.rows()).map((r) => [r.owner, r.lead]);
  const o0 = init.map((r) => [r.owner, r.lead]);
  eq(n('表示'), [await g.text(1, 'owner'), await g.text(3, 'owner'), await g.text(1, 'lead'), await g.text(1, 'due')], ['Tanaka', '', 'Lead0', '2026-01-10']);
  // 貼り付け
  await g.paste(1, 'owner', 'Sato'); eq(n('文字の貼り付けを止める'), await objs(), o0);
  eq(n('onPasteSkipped'), await g.skipped(), [{ rowKey: 1, columnKey: 'owner', text: 'Sato', reason: 'invalid', message: MSG }]);
  await g.paste(1, 'title', 'A\tB\tC\tD\tE'); eq(n('まとめた貼り付けはほかの列だけ'), await g.rows().then((r) => [r[0].title, r[0].owner, r[0].lead, r[0].note, r[0].memo]), ['A', o0[0][0], o0[0][1], 'D', 'E']);
  eq(n('止めたのは 2 つ'), (await g.skipped()).map((s) => s.columnKey), ['owner', 'lead']);
  await g.key('Control+z'); eq(n('元に戻す 1 回'), await g.rows(), init);
  await g.key('Control+y'); eq(n('やり直す'), (await g.rows())[0].memo, 'E'); await g.key('Control+z');
  await g.copy(1, 'owner'); await g.paste(4, 'owner'); eq(n('オブジェクトのセルどうしのコピー → 貼り付け'), await objs(), o0); await g.skipped();
  // エディタ
  await g.click(1, 'owner'); await g.type('Bob'); await g.key('Enter');
  eq(n('打って確定を止める'), [await objs(), await g.msg()], [o0, true]);
  await g.key('Escape'); await g.key('Escape');
  await g.click(2, 'owner'); await g.key('F2'); await g.key('Enter'); eq(n('開いて確定するだけ'), [await objs(), await g.msg()], [o0, false]);
  await g.key('Escape');
  await g.page.locator('.ssg-body-row[data-row-key="2"] .lead').dblclick(); await g.type('zz'); await g.page.locator('#outside').click(); await g.page.waitForTimeout(80);
  eq(n('renderCell の列・外を押して確定'), await objs(), o0);
  await g.click(1, 'owner'); await g.key('Control+;'); eq(n('Ctrl+;'), await objs(), o0);
  await g.range(1, 'owner', 2, 'owner'); await g.type('Zed'); await g.key('Control+Enter'); eq(n('Ctrl+Enter の一括入力'), (await objs()).slice(0, 2), o0.slice(0, 2)); await g.key('Escape'); await g.key('Escape');
  // 写す
  await g.range(4, 'owner', 5, 'owner'); await g.key('Control+d'); eq(n('Ctrl+D はオブジェクトを写す'), await g.val(5, 'owner'), { id: 2, name: 'Sato' }); await g.key('Control+z');
  await g.range(1, 'title', 1, 'owner'); await g.key('Control+r'); eq(n('Ctrl+R title → owner'), await objs(), o0);
  await g.range(1, 'owner', 1, 'lead'); await g.key('Control+r'); eq(n('Ctrl+R owner → lead は文字にならない'), typeof (await g.val(1, 'lead')), 'object');
  eq(n('ここまでで行は最初のまま'), await objs(), o0);
  await g.click(1, 'owner'); await g.fill(2, 'owner'); eq(n('フィル(下)'), await g.val(2, 'owner'), { id: 1, name: 'Tanaka' }); await g.key('Control+z');
  await g.click(1, 'title'); await g.fill(1, 'lead'); eq(n('フィル(右)文字 → オブジェクト'), await objs(), o0);
  await g.click(4, 'owner'); await g.key('Delete'); eq(n('Delete は消せる'), !!(await g.val(4, 'owner')), false); await g.key('Control+z');
  eq(n('元に戻すと最初と同じ'), await g.rows(), init);
  // 空のセル
  await g.paste(3, 'owner', 'Free'); eq(n('空は守らない(ガイドどおり)'), await g.val(3, 'owner'), 'Free'); await g.key('Control+z'); eq(n('空へ戻る'), await g.val(3, 'owner'), null);
  // 1 行の逃げ道
  await g.paste(2, 'note', 'plain text'); eq(n('parseClipboardValue の列は文字が入る'), await g.val(2, 'note'), 'plain text'); await g.key('Control+z'); eq(n('戻る'), await g.val(2, 'note'), { ref: 'R-1' });
  await g.click(2, 'note'); await g.type('typed'); await g.key('Enter'); eq(n('エディタでも入る'), [await g.val(2, 'note'), await g.msg()], ['typed', false]); await g.key('Control+z');
  await g.range(1, 'note', 2, 'note'); await g.key('Control+d'); eq(n('Ctrl+D でも文字が入る'), await g.val(2, 'note'), 'note 0'); await g.key('Control+z');
  await g.click(1, 'note'); await g.fill(2, 'note'); eq(n('フィルでも文字が入る'), typeof (await g.val(2, 'note')), 'string'); await g.key('Control+z');
  await g.skipped();
  // ふつうの列・Date・複数選択
  await g.paste(1, 'due', '2026-05-01'); eq(n('Date のセルへ日付'), await g.val(1, 'due'), '2026-05-01'); await g.key('Control+z');
  await g.paste(1, 'tags', 'React, Go'); eq(n('複数選択へ貼り付け'), await g.val(1, 'tags'), ['react', 'go']); await g.key('Control+z');
  await g.range(1, 'tags', 2, 'tags'); await g.key('Control+d'); eq(n('複数選択の Ctrl+D'), await g.val(2, 'tags'), ['ts', 'go']); await g.key('Control+z');
  await g.click(1, 'tags'); await g.key('Delete'); eq(n('複数選択の Delete'), await g.val(1, 'tags'), []); await g.key('Control+z');
  await g.paste(1, 'qty', '1,234'); eq(n('数'), await g.val(1, 'qty'), 1234); await g.key('Control+z');
  await g.range(1, 'qty', 2, 'qty'); await g.fill(4, 'qty'); eq(n('数の連続データ'), [await g.val(3, 'qty'), await g.val(4, 'qty')], [30, 40]);
  await g.click(1, 'memo'); await g.type('hello'); await g.key('Enter'); eq(n('文字の列'), await g.val(1, 'memo'), 'hello'); await g.key('Control+z');
  await g.range(1, 'due', 2, 'due'); await g.key('Control+d'); eq(n('Date の Ctrl+D'), await g.val(2, 'due'), init[0].due); await g.key('Control+z');
  eq(n('止めた通知は無い'), await g.skipped(), []);
  eq(n('最初と同じ'), await g.rows(), init);
  // 切り取り
  await g.click(1, 'owner'); await g.key('Control+x'); await g.paste(2, 'owner'); eq(n('切り取り → 貼り付けで失わない'), await objs(), o0); await g.skipped(); await g.key('Escape');
  // 並べ替え・絞り込みの後
  await g.grid((grid) => grid.applyState({ sort: [{ columnKey: 'title', direction: 'desc' }] })); await g.page.waitForTimeout(400);
  eq(n('並べ替え'), await g.order(), [6, 5, 4, 3, 2, 1]);
  await g.paste(5, 'owner', 'X\nY'); eq(n('並べ替えた表の貼り付け'), await objs(), o0); eq(n('行のキー'), (await g.skipped()).map((s) => s.rowKey), [5, 4]);
  await g.grid((grid) => grid.applyState({ filters: { globalText: 'alpha' } })); await g.page.waitForTimeout(500);
  eq(n('絞り込み'), await g.order(), [5, 1]);
  await g.paste(5, 'owner', 'X\nY'); eq(n('絞り込んだ表の貼り付け'), [await objs(), (await g.skipped()).map((s) => s.rowKey)], [o0, [5, 1]]);
  await g.grid((grid) => grid.applyState({ filters: { globalText: '' }, sort: [] })); await g.page.waitForTimeout(400);
  // 書き出し・検索と置換
  eq(n('getExportData の value はオブジェクト'), await g.grid((grid) => grid.getExportData().rows[0][1].value), o0[0][0]);
  await g.grid((grid) => grid.openFind({ query: 'Sato', replace: true })); await g.page.waitForTimeout(300);
  const rep = await g.grid((grid) => grid.replaceAll('Kato')); await g.page.waitForTimeout(100);
  eq(n('すべて置換は memo だけ'), [await objs(), await g.val(3, 'memo'), rep], [o0, 'Kato memo', { replaced: 1, skipped: 2 }]);
  await g.grid((grid) => { grid.closeFind(); grid.focus(); }); await g.key('Control+z'); eq(n('置換を戻す'), await g.rows(), init);
  // 所見の再現
  await g.copy(1, 'owner'); await g.paste(3, 'owner'); eq(n('所見: オブジェクトのセルを空のセルへ写しても "[object Object]" は入らない'), (await g.val(3, 'owner')) === '[object Object]', false); await g.key('Control+z');
  await g.click(1, 'owner'); await g.type('Bob'); await g.key('Enter');
  eq(n('所見: エディタの案内の文が最後まで読める'), await g.page.locator('.ssg-cell-editor-error').evaluate((el) => el.scrollWidth <= el.clientWidth), true); await g.key('Escape'); await g.key('Escape');
  eq(n('setCellValues は文字を許した列でもオブジェクトを文字にしない'), (await g.grid((grid) => grid.setCellValues([{ rowKey: 2, columnKey: 'note', value: 'ok' }]))).written, 0);
  await g.page.close();
};
const select = (view) => async () => {
  const n = (s) => `[${view}] ${s}`;
  const g = await open(view); const init = await g.rows();
  const t9 = { id: 9, name: 'Tanaka' }, t1 = { id: 1, name: 'Tanaka' };
  await g.range(2, 'owner', 3, 'owner'); await g.key('Control+d'); eq(n('Ctrl+D は同じ名前でも同じ人'), await g.val(3, 'owner'), t9); await g.key('Control+z');
  await g.click(2, 'owner'); await g.fill(3, 'owner'); eq(n('フィルも同じ人'), await g.val(3, 'owner'), t9); await g.key('Control+z');
  await g.copy(2, 'owner'); await g.paste(3, 'owner'); eq(n('同じ名前の貼り付けは最初の候補(ガイドどおり)'), await g.val(3, 'owner'), t1); await g.key('Control+z');
  await g.copy(2, 'owner'); await g.paste(2, 'owner'); eq(n('自分へ貼っても変わらない'), await g.val(2, 'owner'), t9);
  await g.paste(1, 'owner', 'Nobody'); eq(n('知らない名前'), await g.val(1, 'owner'), t1); eq(n('知らない名前の通知'), await g.skipped(), []);
  await g.click(1, 'owner'); await g.key('Enter'); await g.page.waitForSelector('[role="option"]');
  eq(n('候補に description'), (await g.page.locator('[role="option"]').allInnerTexts()).slice(0, 2).map((t) => t.replace(/\s+/g, ' ')), ['Tanaka Tokyo', 'Tanaka Osaka']);
  await g.page.locator('[role="option"]').nth(1).click(); await g.page.waitForTimeout(80); eq(n('2 人目を選ぶ'), await g.val(1, 'owner'), t9); await g.grid((grid) => grid.focus()); await g.key('Control+z');
  eq(n('最初と同じ'), await g.rows(), init);
  eq(n('CSV は名前'), (await g.grid((grid) => grid.exportCsv())).split(/\r?\n/).slice(1, 4).map((l) => l.split(',')[1]), ['Tanaka', 'Tanaka', '']);
  await g.click(1, 'owner'); await g.key('Alt+ArrowDown'); await g.page.getByRole('menuitem', { name: 'Filter…' }).click(); await g.page.waitForTimeout(400);
  eq(n('filterType: set を足せば名前の候補が出る'), (await g.page.locator('.ssg-filter-popover').innerText()).includes('Aoki'), true); await g.key('Escape');
  await g.grid((grid) => grid.applyState({ filters: { columnFilters: { owner: { kind: 'set', mode: 'include', values: ['9'] } } } })); await g.page.waitForTimeout(400);
  eq(n('候補で絞り込む'), await g.order(), [2]);
  await g.grid((grid) => grid.applyState({ filters: { columnFilters: {} }, sort: [{ columnKey: 'owner', direction: 'asc' }] })); await g.page.waitForTimeout(400);
  eq(n('id の文字の順で並ぶ'), await g.order(), [1, 4, 6, 5, 2, 3]);
  await g.grid((grid) => grid.applyState({ sort: [] }));
  await g.grid((grid) => grid.openFind({ query: 'Sato', replace: true })); await g.page.waitForTimeout(300);
  const rep = await g.grid((grid) => grid.replaceAll('Aoki')); await g.page.waitForTimeout(100);
  eq(n('選択の列の置換は Aoki の人'), [rep, await g.val(4, 'owner'), await g.val(3, 'memo')], [{ replaced: 3, skipped: 0 }, { id: 3, name: 'Aoki' }, 'Aoki memo']);
  await g.page.close();
};
Object.assign(scenarios, { plain: plain('plain'), store: plain('store'), select: select('select'), storeselect: select('storeselect') });
(async () => {
  const t0 = Date.now();
  browser = await chromium.launch(); ctx = await browser.newContext({ viewport: { width: 1200, height: 800 }, permissions: ['clipboard-read', 'clipboard-write'] });
  ctx.setDefaultTimeout(4000);
  for (const [name, run] of Object.entries(scenarios)) {
    if (process.argv[2] && process.argv[2] !== name) continue;
    try { await run(); } catch (e) { total++; console.log('FAIL', name, '例外', e.message.split('\n').slice(0, 4).join(' | ')); }
  }
  eq('ページのエラーと警告は無い', errors, []);
  await browser.close();
  console.log(`${pass} / ${total}  (${((Date.now() - t0) / 1000).toFixed(1)}s)`);
  process.exitCode = pass === total ? 0 : 1;
})();
