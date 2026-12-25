// 追加(2.9.0): どの機能も「使っている途中」で行が減る・消える・動く・空になっても壊れないことの、機能 × 変化の総当たり。
//   2.7.1〜2.8.1 の重い不具合の多くが「開いている / 引いている / 打っている途中で行が変わる」形だったので、機能を足すたびに
//   下の FEATURES へ 1 つ足して確かめる(docs/audits/2026-12-25-sweep/findings.md の「より良くできる所」11)。
//   見るのは 3 つ: ①表が残り、ページのエラーが無い ②操作していた行のほかに値が書かれない ③その後も表が動く(打って確定できる)。
//   Solid 版は SSG_AUDIT_FRAMEWORK=solid HARNESS_BASE=http://127.0.0.1:5179/。
import { open, check, skip, summary, waitIdle, unexpectedPageErrors, cell, header, SUPPORTS, BROWSER } from './pw.mjs';

const TARGET = 8; // 操作する行(表示の番号)。変化の後は、どの変化でもこの番号に別の行が来るか、行が無くなる。

// 行の変化(ページの中で動く)。
const CHANGES = {
  減る: () => window.__setRows(window.__rows().slice(0, 5)),
  その行だけ消える: () => window.__setRows(window.__rows().filter((_, index) => index !== 8)),
  逆の順になる: () => window.__setRows([...window.__rows()].reverse()),
  空になる: () => window.__setRows([]),
};

const setProps = (page, props) => page.evaluate((patch) => window.__setProps(patch), props);
const center = async (locator) => {
  const box = await locator.boundingBox();
  return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
};
const drag = async (page, from, to) => {
  await page.mouse.move(from.x, from.y);
  await page.mouse.down();
  await page.mouse.move(to.x, to.y - 6, { steps: 4 });
  await page.mouse.move(to.x, to.y, { steps: 2 });
};
const release = async (page) => {
  await page.mouse.move(700, 180, { steps: 3 });
  await page.mouse.up();
};
const edit = async (page, key) => {
  await cell(page, TARGET, key).dblclick();
  await waitIdle(page, 120);
};
const confirmKey = (page) => page.keyboard.press('Enter');

// name / scenario / query / start(途中の状態を作る) / opened(作れたことの確かめ) / finish(変化の後に、続きの操作をする)。
const FEATURES = [
  { name: '文字のエディタ', start: async (page) => { await edit(page, 'name'); await page.keyboard.type('zz'); }, opened: '.ssg-cell-editor-input', finish: async (page) => { await page.keyboard.type('yy'); await confirmKey(page); } },
  { name: '数のエディタ', start: async (page) => { await edit(page, 'qty'); await page.keyboard.press('Control+a'); await page.keyboard.type('77'); }, opened: '.ssg-cell-editor-input', finish: async (page) => { await page.keyboard.type('88'); await confirmKey(page); } },
  { name: '選択エディタ', start: (page) => edit(page, 'category'), opened: '[role=listbox]', finish: async (page) => { await page.keyboard.press('ArrowDown'); await confirmKey(page); } },
  { name: '日付のカレンダー', start: (page) => edit(page, 'date'), opened: '[role=grid] [role=gridcell], [role=dialog]', finish: async (page) => { await page.keyboard.press('ArrowDown'); await confirmKey(page); } },
  { name: '自前のエディタ', start: (page) => edit(page, 'custom'), opened: '[data-testid=custom-editor]', finish: confirmKey },
  { name: '行の編集', props: { editMode: 'row' }, start: async (page) => { await edit(page, 'name'); await page.keyboard.type('zz'); }, opened: '.ssg-cell-editor-input', finish: async (page) => { await page.keyboard.type('yy'); await confirmKey(page); } },
  { name: '入力行', query: 'nr=1', start: async (page) => { await page.evaluate(() => window.__grid.focusNewRow()); await waitIdle(page, 150); await page.keyboard.type('new'); }, opened: '.ssg-cell-editor-input', finish: (page) => page.keyboard.press('Escape') },
  { name: '標準の右クリック', props: { enableContextMenu: 'standard', getContextMenuItems: undefined }, start: (page) => cell(page, TARGET, 'name').click({ button: 'right' }), opened: '[role=menuitem]', finish: async (page) => { await page.keyboard.press('ArrowDown'); await page.keyboard.press('Escape'); } },
  { name: '自前の右クリック', start: (page) => cell(page, TARGET, 'name').click({ button: 'right' }), opened: '[role=menuitem]', finish: (page) => page.keyboard.press('Escape') },
  { name: '列のメニュー', start: async (page) => { await cell(page, TARGET, 'name').click(); await page.keyboard.press('Alt+ArrowDown'); }, opened: '[role=menu]', finish: (page) => page.keyboard.press('Escape') },
  { name: '検索バー', props: { find: { replace: true } }, start: async (page) => { await page.evaluate(() => window.__grid.openFind({ query: 'item', replace: true })); await waitIdle(page, 250); }, opened: 'mark.ssg-find-mark', finish: async (page) => { await page.evaluate(() => { window.__grid.findNext(); window.__grid.findPrev(); window.__grid.closeFind(); }); } },
  { name: '範囲を引く', start: async (page) => drag(page, await center(cell(page, TARGET, 'name')), await center(cell(page, TARGET + 1, 'price'))), opened: '.ssg-selection-overlay', finish: release },
  { name: '足した範囲', start: async (page) => { await cell(page, 1, 'name').click(); await cell(page, TARGET, 'qty').click({ modifiers: ['Control'] }); }, opened: '.ssg-selection-overlay--extra', finish: async (page) => { await page.keyboard.press('Control+c'); } },
  { name: 'フィルハンドル', props: { fillHandle: true }, start: async (page) => { await cell(page, TARGET - 2, 'name').click(); await waitIdle(page, 200); await drag(page, await center(page.locator('.ssg-fill-handle').first()), await center(cell(page, TARGET, 'name'))); }, opened: '.ssg-fill-handle', finish: release },
  { name: '行のドラッグ', scenario: 'rowdrag', start: async (page) => { const handle = page.locator(`.ssg-body-row[data-row-index="${TARGET}"] .ssg-row-drag-handle`).first(); await drag(page, await center(handle), await center(cell(page, 3, 'name'))); }, opened: '[data-grid-drag-ghost]', finish: release },
  { name: '行のドラッグ(live)', scenario: 'rowdrag', props: { rowDragMotion: 'live' }, start: async (page) => { const handle = page.locator(`.ssg-body-row[data-row-index="${TARGET}"] .ssg-row-drag-handle`).first(); await drag(page, await center(handle), await center(cell(page, 3, 'name'))); }, opened: '[data-ssg-row-dragging]', finish: release },
  { name: '列のドラッグ', start: async (page) => { await header(page, 'qty').hover(); const grip = header(page, 'qty').locator('.ssg-header-grip').first(); await drag(page, await center(grip), await center(header(page, 'category'))); }, opened: '[data-grid-drag-ghost]', finish: async (page) => { await page.keyboard.press('Escape'); await page.mouse.up(); } },
  { name: '列のドラッグ(live)', props: { columnDragMotion: 'live' }, start: async (page) => { await header(page, 'qty').hover(); const grip = header(page, 'qty').locator('.ssg-header-grip').first(); await drag(page, await center(grip), await center(header(page, 'category'))); }, opened: '[data-ssg-col-dragging]', finish: async (page) => { await page.keyboard.press('Escape'); await page.mouse.up(); } },
  { name: '切り取りの点線', start: async (page) => { await cell(page, TARGET, 'name').click(); await page.keyboard.press('Control+x'); }, opened: '.ssg-copy-range-overlay', finish: (page) => page.keyboard.press('Escape') },
  { name: '展開行', scenario: 'detail', start: async (page) => { await page.evaluate(() => window.__grid.setDetailRowExpanded(window.__rows()[8].id, true)); await cell(page, TARGET, 'name').click(); }, opened: '[data-ssg-detail]', finish: (page) => page.keyboard.press('ArrowDown') },
  { name: '行のグループ', scenario: 'grouping', start: async (page) => { await page.evaluate(() => window.__grid.expandAllGroups()); await waitIdle(page, 300); await cell(page, TARGET, 'name').click(); }, opened: '.ssg-body-cell', finish: async (page) => { await page.evaluate(() => { window.__grid.collapseAllGroups(); window.__grid.expandAllGroups(); }); } },
  { name: 'ツリー', scenario: 'tree', start: (page) => cell(page, TARGET, 'name').click(), opened: '.ssg-tree-cell', finish: async (page) => { await page.evaluate(() => { window.__grid.collapseAllTreeRows(); window.__grid.expandAllTreeRows(); }); } },
  { name: 'ページ送りの 2 ページ目', props: { pagination: { pageSize: 10, pageSizeOptions: [10, 20] } }, start: async (page) => { await page.evaluate(() => window.__grid.setPage(2)); await waitIdle(page, 200); }, opened: '.ssg-body-cell', finish: async (page) => { await page.evaluate(() => { window.__grid.setPage(3); window.__grid.setPage(1); }); } },
  { name: '変更の追跡', query: 'tc=rows', start: async (page) => { await page.evaluate(() => window.__grid.setCellValues([{ rowKey: window.__rows()[8].id, columnKey: 'name', value: 'edited' }])); await waitIdle(page, 150); }, opened: '.ssg-unsaved-mark, .ssg-body-cell--unsaved', finish: async (page) => { await page.evaluate(() => { window.__grid.getChanges(); window.__grid.revertChanges(); }); } },
  { name: 'メモ', notes: true, start: async (page) => { await cell(page, TARGET, 'name').click(); await page.keyboard.press('Shift+F2'); await page.locator('textarea').waitFor(); await page.keyboard.type('memo'); }, opened: 'textarea', finish: (page) => page.keyboard.press('Escape') },
];

// 変化の後で値が変わった行(操作していた行は除く)。空・減る・消えるで無くなった行は見ない。
const changedRows = (page, before, allowed) => page.evaluate(({ before, allowed }) => {
  const prev = new Map(before.map(([id, text]) => [id, text]));
  return window.__rows().filter((row) => prev.has(row.id) && !allowed.includes(row.id) && prev.get(row.id) !== JSON.stringify(row)).map((row) => row.id);
}, { before, allowed });

async function run(feature, change) {
  const label = `${feature.name} × ${change}`;
  const { page, pageErrors, close } = await open(feature.scenario ?? 'basic', { query: ['n=30', feature.query].filter(Boolean).join('&') });
  const problems = [];
  try {
    if (feature.props) {
      // undefined は evaluate で落ちるので、消す名前はページの中で undefined にする。
      await page.evaluate(({ patch, removed }) => window.__setProps({ ...patch, ...Object.fromEntries(removed.map((key) => [key, undefined])) }), {
        patch: Object.fromEntries(Object.entries(feature.props).filter(([, value]) => value !== undefined)),
        removed: Object.keys(feature.props).filter((key) => feature.props[key] === undefined),
      });
    }
    if (feature.notes) {
      await page.evaluate(() => {
        const set = (next) => window.__setProps({ cellNotes: next, onCellNotesChange: set });
        set([]);
      });
    }
    await waitIdle(page, 200);
    const before = await page.evaluate(() => window.__rows().map((row) => [row.id, JSON.stringify(row)]));
    await feature.start(page);
    await page.locator(feature.opened).first().waitFor({ timeout: 3000 }).catch(() => problems.push(`途中の状態を作れていない(${feature.opened})`));
    // 操作していた行だけは値が変わってよい(打ちかけの確定・変更の追跡の下ごしらえ)。グループ・ツリー・ページでは書かないので空。
    const allowed = feature.scenario && feature.scenario !== 'basic' ? [] : [before[TARGET][0]];
    await page.evaluate(CHANGES[change]);
    await waitIdle(page, 250);
    await feature.finish(page);
    await waitIdle(page, 200);
    if ((await page.locator('.ssg-root').count()) !== 1) {
      problems.push('表が消えた');
    }
    const changed = await changedRows(page, before, allowed);
    if (changed.length > 0) {
      problems.push(`別の行の値が変わった: ${changed.join()}`);
    }
    // その後も動くこと: 開いたものを閉じ、1 行にして、打って確定する。
    await page.keyboard.press('Escape');
    await page.evaluate(() => window.__setRows([{ id: 7001, name: '後の行', qty: 1, price: 1, category: 'x', status: 'open', date: '2026-01-01', active: false, note: '' }]));
    await waitIdle(page, 300);
    if (feature.scenario === 'grouping') {
      await page.evaluate(() => window.__grid.expandAllGroups());
      await waitIdle(page, 200);
    }
    const target = page.locator('.ssg-body-cell[data-ssg-col-key="name"]', { hasText: '後の行' }).first();
    await target.click({ timeout: 3000 }).then(async () => {
      await page.keyboard.type('ok');
      await page.keyboard.press(feature.name === '行の編集' ? 'Control+Enter' : 'Enter');
      if (feature.name === '行の編集') {
        await page.evaluate(() => window.__grid.stopRowEdit());
      }
      await waitIdle(page, 250);
    }).catch((error) => problems.push(`その後の行を押せない: ${String(error).split('\n')[0]}`));
    const after = await page.evaluate(() => window.__rows().find((row) => row.id === 7001)?.name);
    if (after !== 'ok') {
      problems.push(`その後に打っても入らない: ${after}`);
    }
    problems.push(...unexpectedPageErrors(pageErrors));
  } catch (error) {
    problems.push(`台本が止まった: ${String(error).split('\n')[0]}`, ...unexpectedPageErrors(pageErrors));
  } finally {
    await close();
  }
  check(label, problems.length === 0, problems.length === 0 ? undefined : problems);
}

const only = process.env.SSG_AUDIT_ONLY;
const jobs = FEATURES.filter((feature) => !only || feature.name.includes(only)).flatMap((feature) => Object.keys(CHANGES).map((change) => () => run(feature, change)));
// WebDriver(webkitgtk / geckodriver)は同時に 1 つしか開けないので 1 つずつ。ほかは 3 つ並べる(1 つずつだと約 3 分かかる)。
const lanes = BROWSER === 'webkitgtk' || BROWSER === 'geckodriver' ? 1 : 3;
await Promise.all(Array.from({ length: lanes }, async () => {
  while (jobs.length > 0) {
    await jobs.shift()();
  }
}));
if (!SUPPORTS.cdp) {
  skip('変換の途中で行が変わる', 'CDP の Input.imeSetComposition が要る(Chromium の t-v281 で確かめる)');
}
summary();