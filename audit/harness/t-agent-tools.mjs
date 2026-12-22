// 追加(1.14.0 / AI エージェントの道具): /ai の createGridAgentTools を実ブラウザのグリッドで動かす確かめ(`?s=basic&n=60&tc=1`。
//   列の定義はハーネスの既定 = ID は左に固定、状態は右に固定、非表示の列あり。window.__agent から道具を作る)。
//   - 道具の一覧(既定は見え方の 3 つ、許すと 6 つ)と注釈(読む道具は readOnlyHint、行の文字を返す道具は untrustedContentHint)。
//   - get_view: 列・今の条件・件数・選択。行のデータは返さない・columnHints で false の列は出さない。
//   - set_view: 絞り込み・並び・列を隠す → 表の行と見出し・getState()・件数。使えない条件は dropped。見せない列がある表では
//     search を入れない(見せない列の中身に当たるため)。
//   - read_rows: 今の並びの行・select の列は候補の名前・上限・more・行のキーが表の data-row-key と同じ。
//   - go_to_row: 遠くの行へスクロールしてそのセルがアクティブ(画面の中)・文字で書いた数のキー・絞り込みで隠れた行は失敗。
//   - read_selection: マウスで選んだ範囲・多すぎると truncated。
//   - set_cells: 貼り付けと同じ規則(全角の数・候補の名前・読み取り専用・候補に無い値・reject の検査・見せない列)→ 表の文字と
//     未保存の印・onRowsChange は 1 回・結果に件数と undoable・本物の Ctrl+Z 1 回で全部戻る。confirm(false / Promise の true)・表ごとの readOnly。
//   - WebMCP: 模擬の document.modelContext へ登録 → 道具を呼ぶ → abort で外れる。WebMCP の無いページでは false。同じ名前の
//     道具があると、この呼び出しで登録した道具をまとめて外して false。書く道具の注釈は consequentialHint。
//     Chromium では本物の WebMCP(--enable-features=WebMCP の document.modelContext)にも登録し、getTools() の一覧と注釈・
//     executeTool で読む / 書く(表に入る)・同じ名前を登録し直すと警告して false・abort で外れることを見る。
//   - 壊れた入力・無い道具・表が無いときは { ok: false }(throw しない)。ページのエラーが無いこと。
//   追加(2.2.0 / 道具を広げる): 既定は 6 つ(見え方の 3 つ + 詳細フィルター・ページ・開閉)、許すと 12 になる(2.6.0 の find_rows で 13)。
//   - get_view の features(getCapabilities)と allowed・view の行の選択と未保存の変更。
//   - set_view の文字の条件(で始まる)・2 つ目の条件(join または)・列の固定と並び(allowColumnLayout)。
//   - set_advanced_filter(無い表は断る → enableAdvancedFilter で書く → 表の行・getState()・null で外す)。
//   - set_page(無い表は断る → pagination で 2 ページ目・1 ページの行の数)。
//   - select_rows(set / add / remove / all / none → チェックの数・行の aria-selected・onRowSelectionChange)。
//   - read_changes / revert_changes(confirm の要求・1 行だけ戻す・本物の Ctrl+Z で戻した変更が戻る・null で全部)。
//   - ?s=tree の read_rows の木の形と open_rows・?s=grouping の open_rows(groups)と read_rows の group・
//     ?s=detail の open_rows(detailRows)・?s=groups の open_rows(columnGroups)と並べ替えの断り。
//   追加(2.2.0 / メモの書き込みと行の追加・削除。?tc=rows の別のページ): set_notes / add_rows / delete_rows を許すと 15 の道具(2.6.0 で 16)。
//   - set_notes: confirm の要求(notes の前と後)→ メモの印・onCellNotesChange・getCellNotes()・read_rows の notes・空の文字で消す。
//   - add_rows: confirm の要求(rows の値)→ 指定の行の後に 2 行・値・追加の印・足した行を選ぶ・onRowsChange 1 回・本物の Ctrl+Z 1 回で消える。
//     before と after の両方は断る。readOnly の間は断り、getCapabilities().insertRows は true のまま。
//   - delete_rows: 2 行を消す → 表から消え、消した行の値を返す・本物の Ctrl+Z 1 回で戻る・見せない列に値のある行は消さない・confirm が false なら消さない。
//   Solid 版は SSG_AUDIT_FRAMEWORK=solid HARNESS_BASE=http://127.0.0.1:5179/。スクリーンショットは .out/agent-tools-<版>-<ブラウザ>.png。
import { open, check, skip, summary, waitIdle, unexpectedPageErrors, cell, events, clearEvents, BROWSER, FRAMEWORK, OUT } from './pw.mjs';

const modifier = 'Control';

// 道具を作る(ページの中)。名前は audit、行は 20 行まで、選択は 30 セルまで、書くのを許す、非表示の secret は見せない。
const setupTools = (page, extra = '') =>
  page.evaluate((extraSource) => {
    window.__agentCalls = [];
    const extraOptions = extraSource ? new Function(`return (${extraSource});`)() : {};
    window.__agentTools = window.__agent.createGridAgentTools({
      grid: () => window.__grid,
      columns: window.__columns(),
      name: 'audit',
      description: 'ハーネスの表',
      columnHints: { secret: false, qty: '個' },
      readRows: { maxRows: 20 },
      readSelection: { maxCells: 30 },
      editCells: true,
      allowColumnVisibility: true,
      // 変更(2.2.0 の別視点のレビュー R2-11): select_rows は allowRowSelection のときだけ出る。
      allowRowSelection: true,
      onToolCall: (call) => window.__agentCalls.push(call.name),
      ...extraOptions,
    });
    return window.__agentTools.definitions.map((tool) => tool.name);
  }, extra);

const run = (page, name, input) => page.evaluate(({ name, input }) => window.__agentTools.execute(name, input), { name, input });

// 表に描いている行のキー(上から)。
const renderedKeys = (page) =>
  page.evaluate(() => {
    const seen = new Map();
    for (const row of document.querySelectorAll('.ssg-body-row[data-row-key]')) {
      const index = Number(row.getAttribute('data-row-index'));
      if (!seen.has(index)) seen.set(index, row.getAttribute('data-row-key'));
    }
    return [...seen.entries()].sort((a, b) => a[0] - b[0]).map((entry) => entry[1]);
  });

const cellByKey = (page, rowKey, colKey) =>
  page.evaluate(
    ({ rowKey, colKey }) => {
      const element = document.querySelector(`.ssg-body-row[data-row-key="${rowKey}"] .ssg-body-cell[data-ssg-col-key="${colKey}"]`);
      if (!element) return null;
      const scroller = document.querySelector('.ssg-scroll-container').getBoundingClientRect();
      const rect = element.getBoundingClientRect();
      return {
        text: element.textContent.trim(),
        unsaved: element.classList.contains('ssg-body-cell--unsaved'),
        active: element.classList.contains('ssg-body-cell--active') || element.getAttribute('aria-selected') === 'true',
        inView: rect.top >= scroller.top - 1 && rect.bottom <= scroller.bottom + 1,
      };
    },
    { rowKey, colKey },
  );

const { page, pageErrors, close } = await open('basic', { query: 'n=60&tc=1' });

// ───────────────────────── 道具の一覧 ─────────────────────────
const defaultNames = await page.evaluate(() =>
  window.__agent.createGridAgentTools({ grid: () => window.__grid, columns: window.__columns() }).definitions.map((tool) => tool.name),
);
// 変更(2.2.0): 既定は 6 つ(見え方の 3 つ + 詳細フィルター・ページ・開閉)、許すと 12。
// 変更(2.6.0): readRows で find_rows も出るので、それぞれ 1 つ増える。
const DEFAULT_TOOL_NAMES = ['get_view', 'set_view', 'set_advanced_filter', 'set_page', 'open_rows', 'go_to_row'];
const ALL_TOOL_NAMES = [...DEFAULT_TOOL_NAMES, 'read_rows', 'find_rows', 'read_changes', 'read_selection', 'select_rows', 'set_cells', 'revert_changes'];
check(
  '既定の道具は 6 つ(grid_ の頭)',
  JSON.stringify(defaultNames) === JSON.stringify(DEFAULT_TOOL_NAMES.map((name) => `grid_${name}`)),
  defaultNames,
);
const withoutSelection = await setupTools(page, '{ allowRowSelection: false }');
check(
  'select_rows(2.2.0): allowRowSelection が無ければ出さない(読む / 書く道具を許しても 12)',
  JSON.stringify(withoutSelection) === JSON.stringify(ALL_TOOL_NAMES.filter((name) => name !== 'select_rows').map((name) => `audit_${name}`)),
  withoutSelection,
);
const names = await setupTools(page);
check('許すと 13(audit_ の頭)', JSON.stringify(names) === JSON.stringify(ALL_TOOL_NAMES.map((name) => `audit_${name}`)), names);
const annotations = await page.evaluate(() => Object.fromEntries(window.__agentTools.tools.map((tool) => [tool.name, tool.annotations])));
check(
  '注釈: 読む道具は readOnlyHint、行の文字を返す道具は untrustedContentHint、書く道具は readOnlyHint: false',
  annotations.audit_get_view.readOnlyHint === true &&
    annotations.audit_read_rows.readOnlyHint === true &&
    annotations.audit_read_rows.untrustedContentHint === true &&
    annotations.audit_read_selection.untrustedContentHint === true &&
    annotations.audit_set_cells.readOnlyHint === false &&
    annotations.audit_set_cells.consequentialHint === true &&
    annotations.audit_set_view.readOnlyHint === false &&
    annotations.audit_read_changes.readOnlyHint === true &&
    annotations.audit_read_changes.untrustedContentHint === true &&
    annotations.audit_revert_changes.readOnlyHint === false &&
    annotations.audit_revert_changes.consequentialHint === true &&
    annotations.audit_select_rows.readOnlyHint === false &&
    annotations.audit_set_advanced_filter.readOnlyHint === false &&
    annotations.audit_set_page.readOnlyHint === false &&
    annotations.audit_open_rows.readOnlyHint === false,
  annotations,
);
const schemaJson = await page.evaluate(() => JSON.stringify(window.__agentTools.definitions));
check('定義は JSON にでき、見せない列(secret)の名前を含まない', !schemaJson.includes('secret') && schemaJson.length > 1000, schemaJson.length);

// ───────────────────────── get_view ─────────────────────────
const view = await run(page, 'audit_get_view', {});
check('get_view: ok・件数 60 / 60・選択なし', view.ok === true && view.rowCounts?.shown === 60 && view.rowCounts?.total === 60 && view.activeCell === null, {
  ok: view.ok,
  rowCounts: view.rowCounts,
  activeCell: view.activeCell,
});
const viewJson = JSON.stringify(view);
check('get_view: 行のデータ(item-000001 / note 1)を返さない', !viewJson.includes('item-000001') && !viewJson.includes('note 1'), viewJson.length);
check('get_view: 列の一覧に数量(補足「個」)があり、secret は無い', viewJson.includes('qty') && viewJson.includes('個') && !viewJson.includes('secret'));
check('get_view: editCells のときだけ書ける列の説明(editableColumns)', Array.isArray(view.editableColumns) && view.editableColumns.length > 0, view.editableColumns?.length);

// ───────────────────────── set_view ─────────────────────────
await clearEvents(page);
const setView = await run(page, 'audit_set_view', {
  mode: 'replace',
  filters: [
    { column: 'category', op: 'in', value: null, values: ['A'], to: null },
    { column: 'nope', op: '=', value: '1', values: null, to: null },
  ],
  sort: [{ column: 'qty', direction: 'desc' }],
  search: null,
  hide: ['note'],
  show: [],
});
await waitIdle(page, 300);
check('set_view: ok・変わった・件数 15 / 60', setView.ok === true && setView.changed === true && setView.rowCounts?.shown === 15 && setView.rowCounts?.total === 60, setView);
check('set_view: 無い列の条件は dropped に理由', Array.isArray(setView.dropped) && setView.dropped.length === 1, setView.dropped);
const stateAfter = await page.evaluate(() => {
  const state = window.__grid.getState();
  return { filters: Object.keys(state.filters.columnFilters), sort: state.sort };
});
check('set_view: getState() に条件と並び', stateAfter.filters.includes('category') && stateAfter.sort[0]?.columnKey === 'qty' && stateAfter.sort[0]?.direction === 'desc', stateAfter);
const categoryTexts = await page.evaluate(() =>
  [...document.querySelectorAll('.ssg-body-row .ssg-body-cell[data-ssg-col-key="category"]')].map((element) => element.textContent.trim()),
);
check('set_view: 表の行はカテゴリ A だけ', categoryTexts.length > 0 && categoryTexts.every((text) => text.includes('A')), categoryTexts.slice(0, 5));
const noteHeader = await page.locator('.ssg-header-cell[data-ssg-col-key="note"]').count();
check('set_view: 隠した列(備考)の見出しが消え、onColumnsChange が呼ばれた', noteHeader === 0 && (await events(page, 'onColumnsChange')).length >= 1, noteHeader);
const unchanged = await run(page, 'audit_set_view', JSON.stringify({ mode: 'refine', filters: [], sort: null, search: null, hide: [], show: [] }));
check('set_view: 何も変えない答え(refine・sort: null = 今の並びのまま。JSON の文字)は changed: false', unchanged.ok === true && unchanged.changed === false, unchanged);

// ───────────────────────── read_rows ─────────────────────────
const read = await run(page, 'audit_read_rows', { start: 0, count: 100, columns: ['id', 'name', 'qty', 'category'] });
const keysOnScreen = await renderedKeys(page);
check(
  'read_rows: 上限 20 行の中で今の 15 行・more: false・列は頼んだ 4 つ',
  read.ok === true && read.rows?.length === 15 && read.more === false && JSON.stringify(read.columns) === JSON.stringify(['id', 'name', 'qty', 'category']),
  { ok: read.ok, length: read.rows?.length, more: read.more, columns: read.columns },
);
check(
  'read_rows: 行のキーが表の data-row-key と同じ並び',
  read.rows?.slice(0, keysOnScreen.length).every((row, index) => String(row.key) === keysOnScreen[index]),
  { read: read.rows?.slice(0, 5).map((row) => row.key), screen: keysOnScreen.slice(0, 5) },
);
const qtyValues = read.rows?.map((row) => row.cells[2]).filter((text) => text !== '').map((text) => Number(String(text).replace(/,/g, '')));
check(
  'read_rows: 数量は多い順(書式なしの数)・カテゴリは候補の名前',
  qtyValues.every((value, index) => index === 0 || qtyValues[index - 1] >= value) && read.rows.every((row) => row.cells[3] === 'カテゴリ A'),
  { qty: qtyValues.slice(0, 5), category: read.rows?.[0]?.cells[3] },
);
const page2 = await run(page, 'audit_read_rows', { start: 10, count: 20, columns: null });
check(
  'read_rows: start 10 から 5 行・columns: null は表示しているすべて(隠した備考と secret は無い)',
  page2.ok === true && page2.rows?.length === 5 && !page2.columns.includes('note') && !page2.columns.includes('secret') && page2.columns.includes('status'),
  { length: page2.rows?.length, columns: page2.columns },
);
const badColumn = await run(page, 'audit_read_rows', { start: 0, count: 5, columns: ['secret'] });
check('read_rows: 見せない列を頼むと { ok: false }', badColumn.ok === false && typeof badColumn.error === 'string', badColumn);

// 見え方を戻す(全部の行・備考も見せる)。
const reset = await run(page, 'audit_set_view', { mode: 'replace', filters: [], sort: [], search: null, hide: [], show: ['note'] });
await waitIdle(page, 300);
check('set_view: replace の空で条件を外し、show で列を戻す', reset.ok === true && reset.rowCounts?.shown === 60 && (await page.locator('.ssg-header-cell[data-ssg-col-key="note"]').count()) === 1, reset.rowCounts);

// 見せない列(columnHints で false)がある表では検索を使わせない(見せない列の中身に当たるため)。
const searchLocked = await run(page, 'audit_set_view', { mode: 'refine', filters: [], sort: [], search: 'item-000001', hide: [], show: [] });
await waitIdle(page, 200);
const globalText = await page.evaluate(() => window.__grid.getState().filters.globalText);
check('set_view: 見せない列がある表では search を入れず dropped で伝える', searchLocked.ok === true && globalText === '' && Array.isArray(searchLocked.dropped) && searchLocked.dropped.length === 1 && searchLocked.rowCounts?.shown === 60, {
  searchLocked,
  globalText,
});

// ───────────────────────── go_to_row ─────────────────────────
const go = await run(page, 'audit_go_to_row', { rowKey: '55', index: null, column: 'status' });
await waitIdle(page, 300);
const target55 = await cellByKey(page, 55, 'status');
const active = await page.evaluate(() => window.__grid.getActiveCell());
check('go_to_row: 文字で書いた数のキー "55" で行 55 の状態へ', go.ok === true && go.rowKey === 55 && go.column === 'status', go);
check('go_to_row: 行 55 の状態のセルが画面の中でアクティブ', target55?.inView === true && active?.row === 54, { target55, active });
const goIndex = await run(page, 'audit_go_to_row', { rowKey: null, index: 2, column: null });
check('go_to_row: index 2 と column: null(今の列)', goIndex.ok === true && goIndex.rowKey === 3 && goIndex.column === 'status', goIndex);
await run(page, 'audit_set_view', { mode: 'replace', filters: [{ column: 'category', op: 'in', value: null, values: ['B'], to: null }], sort: [], search: null, hide: [], show: [] });
await waitIdle(page, 300);
const hiddenRow = await run(page, 'audit_go_to_row', { rowKey: 1, index: null, column: null });
check('go_to_row: 絞り込みで隠れた行は { ok: false } と理由', hiddenRow.ok === false && /not in the current view/.test(hiddenRow.error), hiddenRow);
await run(page, 'audit_set_view', { mode: 'replace', filters: [], sort: [], search: null, hide: [], show: [] });
await waitIdle(page, 300);

// ───────────────────────── read_selection ─────────────────────────
await page.evaluate(() => window.__grid.scrollToRow?.(0));
await page.locator('.ssg-scroll-container').evaluate((element) => {
  element.scrollTop = 0;
  element.scrollLeft = 0;
});
await waitIdle(page, 200);
await cell(page, 0, 'name').click();
await cell(page, 2, 'qty').click({ modifiers: ['Shift'] });
await waitIdle(page, 150);
const selection = await run(page, 'audit_read_selection', {});
check(
  'read_selection: マウスで選んだ 3 行 × 名前・数量',
  selection.ok === true &&
    JSON.stringify(selection.columns) === JSON.stringify(['name', 'qty']) &&
    selection.rows?.map((row) => row.key).join(',') === '1,2,3' &&
    selection.rows?.[0]?.cells[0] === 'item-000001' &&
    selection.truncated === false &&
    selection.selection?.rows === 3,
  { columns: selection.columns, keys: selection.rows?.map((row) => row.key), first: selection.rows?.[0], truncated: selection.truncated },
);
await page.keyboard.press(`${modifier}+a`);
await waitIdle(page, 150);
const big = await run(page, 'audit_read_selection', {});
check('read_selection: すべて選ぶと 30 セルまでで truncated', big.ok === true && big.truncated === true && big.rows.length * big.columns.length <= 30 && big.rows.length >= 1, {
  rows: big.rows?.length,
  columns: big.columns?.length,
  truncated: big.truncated,
});
await cell(page, 0, 'name').click();
await waitIdle(page, 100);

// ───────────────────────── set_cells ─────────────────────────
const before = await page.evaluate(() => window.__rows().slice(0, 8).map((row) => ({ ...row })));
await clearEvents(page);
const written = await run(page, 'audit_set_cells', {
  edits: [
    { rowKey: 1, column: 'name', value: 'エージェント' },
    { rowKey: 2, column: 'qty', value: '１２' },
    { rowKey: '3', column: 'category', value: 'カテゴリ B' },
    { rowKey: 8, column: 'active', value: true },
    { rowKey: 4, column: 'qty', value: -5 },
    { rowKey: 5, column: 'category', value: 'Z' },
    { rowKey: 6, column: 'secret', value: 'x' },
    { rowKey: 9999, column: 'name', value: 'x' },
  ],
});
await waitIdle(page, 250);
const reasons = Object.fromEntries((written.skipped ?? []).map((skip) => [`${skip.rowKey}/${skip.column}`, skip.reason]));
check('set_cells: 4 つ書いて 4 つ飛ばす', written.ok === true && written.written === 4 && written.skipped?.length === 4, written);
check('set_cells: 結果に書いた後の件数と元に戻せること(undoable)', written.rowCounts?.shown === 60 && written.rowCounts?.loading === false && written.undoable === true, {
  rowCounts: written.rowCounts,
  undoable: written.undoable,
});
check(
  'set_cells: 飛ばした理由(reject の検査 = invalid・候補に無い = notOption・見せない列 = noColumn・無い行 = notShown)',
  reasons['4/qty'] === 'invalid' && reasons['5/category'] === 'notOption' && reasons['6/secret'] === 'noColumn' && reasons['9999/name'] === 'notShown',
  reasons,
);
const after = await page.evaluate(() => window.__rows().slice(0, 8));
check(
  'set_cells: 値は貼り付けと同じ規則(全角の数 → 12・候補の名前 → B・チェックボックス true)',
  after[0].name === 'エージェント' && after[1].qty === 12 && after[2].category === 'B' && after[7].active === true && after[3].qty === before[3].qty && after[4].category === before[4].category,
  { name: after[0].name, qty: after[1].qty, category: after[2].category, active: after[7].active },
);
const cell1 = await cellByKey(page, 1, 'name');
const cell3 = await cellByKey(page, 3, 'category');
check('set_cells: 表の文字が変わり、未保存の印が付く', cell1?.text === 'エージェント' && cell1?.unsaved === true && cell3?.text.includes('B') && cell3?.unsaved === true, { cell1, cell3 });
const changes = await page.evaluate(() => window.__grid.getChanges());
check('set_cells: getChanges() は 4 セル・onRowsChange は 1 回', changes.cellCount === 4 && (await events(page, 'onRowsChange')).length === 1, {
  cellCount: changes.cellCount,
  onRowsChange: (await events(page, 'onRowsChange')).length,
});
await page.screenshot({ path: `${OUT}agent-tools-${FRAMEWORK}-${BROWSER}.png` });
// 本物の Ctrl+Z 1 回で全部戻る(グリッドにフォーカスを置いてから)。
await cell(page, 0, 'id').click();
await page.keyboard.press(`${modifier}+z`);
await waitIdle(page, 250);
const undone = await page.evaluate(() => window.__rows().slice(0, 8));
const changesAfterUndo = await page.evaluate(() => window.__grid.getChanges());
const cell1Undone = await cellByKey(page, 1, 'name');
check(
  '本物の Ctrl+Z 1 回で 4 セルとも戻り、印も消える',
  undone[0].name === before[0].name && undone[1].qty === before[1].qty && undone[2].category === before[2].category && undone[7].active === before[7].active && changesAfterUndo.cellCount === 0 && cell1Undone?.unsaved === false,
  { name: undone[0].name, cellCount: changesAfterUndo.cellCount, cell1Undone },
);
const same = await run(page, 'audit_set_cells', { edits: [{ rowKey: 1, column: 'name', value: before[0].name }] });
check('set_cells: 同じ値は unchanged で書かない', same.ok === true && same.written === 0 && same.skipped?.[0]?.reason === 'unchanged', same);
const tooMany = await run(page, 'audit_set_cells', { edits: Array.from({ length: 501 }, (_, index) => ({ rowKey: 1, column: 'name', value: `x${index}` })) });
check('set_cells: 上限(既定 500)を超えると何も書かず { ok: false }', tooMany.ok === false && (await page.evaluate(() => window.__rows()[0].name)) === before[0].name, tooMany);

// confirm: false で書かない・Promise の true で書く(summary は文言のキー agentEditSummary)。
await setupTools(page, '{ confirm: (request) => { window.__confirmRequest = request; return false; } }');
const declined = await run(page, 'audit_set_cells', { edits: [{ rowKey: 1, column: 'name', value: '確かめる' }] });
const confirmRequest = await page.evaluate(() => window.__confirmRequest);
check(
  'confirm が false なら書かず、summary は「1 セルを書き換えます(「名前」)」',
  declined.ok === false && (await page.evaluate(() => window.__rows()[0].name)) === before[0].name && confirmRequest?.summary === '1 セルを書き換えます(「名前」)' && confirmRequest?.tool === 'audit_set_cells',
  { declined, confirmRequest },
);
await setupTools(page, '{ confirm: () => new Promise((resolve) => setTimeout(() => resolve(true), 50)) }');
const accepted = await run(page, 'audit_set_cells', { edits: [{ rowKey: 1, column: 'name', value: '確かめた' }] });
await waitIdle(page, 200);
check('confirm が Promise の true なら書く', accepted.ok === true && accepted.written === 1 && (await page.evaluate(() => window.__rows()[0].name)) === '確かめた', accepted);
await cell(page, 0, 'id').click();
await page.keyboard.press(`${modifier}+z`);
await waitIdle(page, 200);

// 表ごとの readOnly。
await setupTools(page);
await page.evaluate(() => window.__setProps({ readOnly: true }));
await waitIdle(page, 200);
const readOnly = await run(page, 'audit_set_cells', { edits: [{ rowKey: 2, column: 'name', value: 'x' }] });
check('表が readOnly のときは書かず readOnly', readOnly.ok === true && readOnly.written === 0 && readOnly.skipped?.[0]?.reason === 'readOnly', readOnly);
await page.evaluate(() => window.__setProps({ readOnly: false }));
await waitIdle(page, 200);

// ───────────────────────── 2.2.0: 表の機能を読む・変える ─────────────────────────
const resetView = { mode: 'replace', filters: [], sort: [], search: null, hide: [], show: [] };
await setupTools(page, '{ allowColumnLayout: true }');
const view22 = await run(page, 'audit_get_view', {});
check(
  'get_view(2.2.0): features に表の機能(行の選択は multiple・変更の追跡あり・ページ送りと詳細フィルターなし)',
  view22.features?.rowSelection === 'multiple' &&
    view22.features?.changeTracking === true &&
    view22.features?.pagination === false &&
    view22.features?.advancedFilter === false &&
    view22.features?.readOnly === false,
  view22.features,
);
check(
  'get_view(2.2.0): allowed に詳細フィルター(使えない)と列の並べ方(許す)・view に行の選択と未保存の変更',
  view22.allowed?.some((line) => /Advanced filter: not available/.test(line)) &&
    view22.allowed?.some((line) => /Column order and pinning: allowed/.test(line)) &&
    view22.view?.rowSelection !== undefined &&
    view22.view?.unsavedChanges !== undefined,
  { allowed: view22.allowed, rowSelection: view22.view?.rowSelection, unsaved: view22.view?.unsavedChanges },
);

// 文字の条件の種類と 2 つ目の条件。
const startsWith = await run(page, 'audit_set_view', {
  ...resetView,
  filters: [{ column: 'name', op: 'startsWith', value: 'item-00001', values: null, to: null, join: null }],
});
await waitIdle(page, 300);
const startsKeys = await renderedKeys(page);
check(
  'set_view(2.2.0): 名前が「item-00001」で始まる → 10 行(10〜19)',
  startsWith.ok === true && startsWith.rowCounts?.shown === 10 && startsKeys.join(',') === '10,11,12,13,14,15,16,17,18,19',
  { startsWith, startsKeys },
);
const oneCondition = await run(page, 'audit_set_view', {
  ...resetView,
  filters: [
    { column: 'name', op: 'startsWith', value: 'item-00001', values: null, to: null, join: null },
    { column: 'name', op: 'endsWith', value: '5', values: null, to: null, join: 'or' },
  ],
});
check('set_view(2.2.0): 条件が 1 つの表では 2 つ目の条件を dropped で伝える', oneCondition.ok === true && oneCondition.dropped?.length === 1 && oneCondition.rowCounts?.shown === 10, oneCondition);
await page.evaluate(() => window.__setProps({ filterConditions: 2 }));
await waitIdle(page, 200);
const second = await run(page, 'audit_set_view', {
  ...resetView,
  filters: [
    { column: 'name', op: 'startsWith', value: 'item-00001', values: null, to: null, join: null },
    { column: 'name', op: 'endsWith', value: '5', values: null, to: null, join: 'or' },
  ],
});
await waitIdle(page, 300);
const secondState = await page.evaluate(() => window.__grid.getState().filters.columnFilters.name);
const secondKeys = await renderedKeys(page);
check(
  'set_view(2.2.0): filterConditions 2 なら「で始まる」または「で終わる」→ 15 行・getState() に second',
  second.ok === true && second.rowCounts?.shown === 15 && secondState?.second?.join === 'or' && secondKeys.includes('5') && secondKeys.includes('55') && secondKeys.includes('12'),
  { second, secondState, secondKeys },
);
const secondView = await run(page, 'audit_get_view', {});
const nameFilters = (secondView.view?.filters ?? []).filter((item) => item.column === 'name');
check('get_view(2.2.0): 名前の条件が 2 つ(2 つ目は join: "or")', nameFilters.length === 2 && nameFilters[1]?.join === 'or' && nameFilters[1]?.op === 'endsWith', nameFilters);
await run(page, 'audit_set_view', resetView);
await page.evaluate(() => window.__setProps({ filterConditions: 1 }));
await waitIdle(page, 300);

// 詳細フィルター。
const advancedOff = await run(page, 'audit_set_advanced_filter', { filter: null });
check('set_advanced_filter(2.2.0): 詳細フィルターの無い表は { ok: false }', advancedOff.ok === false && /not available/.test(advancedOff.error), advancedOff);
await page.evaluate(() => window.__setProps({ enableAdvancedFilter: true }));
await waitIdle(page, 200);
const advancedInput = {
  filter: {
    join: 'or',
    items: [
      { column: 'price', op: 'greaterThanOrEqual', value: '900', to: null, values: null },
      { column: 'id', op: 'lessThanOrEqual', value: '3', to: null, values: null },
    ],
  },
};
const advanced = await run(page, 'audit_set_advanced_filter', advancedInput);
await waitIdle(page, 300);
const advancedExpected = await page.evaluate(() => window.__rows().filter((row) => row.price >= 900 || row.id <= 3).map((row) => String(row.id)));
const advancedState = await page.evaluate(() => window.__grid.getState().filters.advancedFilter);
const advancedKeys = await renderedKeys(page);
check(
  'set_advanced_filter(2.2.0): 単価 900 以上か ID 3 以下 → 表の行・件数・getState() が同じ',
  advanced.ok === true &&
    advanced.rowCounts?.shown === advancedExpected.length &&
    advancedState?.join === 'or' &&
    advancedState?.items?.length === 2 &&
    advancedKeys.length === advancedExpected.length &&
    advancedKeys.every((key) => advancedExpected.includes(key)),
  { advanced, expected: advancedExpected, advancedKeys, advancedState },
);
const advancedView = await run(page, 'audit_get_view', {});
check(
  'get_view(2.2.0): view.advancedFilter に今の詳細フィルター・allowed は使える',
  advancedView.view?.advancedFilter?.join === 'or' && advancedView.view?.advancedFilter?.items?.length === 2 && advancedView.allowed?.some((line) => /Advanced filter: allowed/.test(line)),
  advancedView.view?.advancedFilter,
);
const advancedBad = await run(page, 'audit_set_advanced_filter', {
  filter: { join: 'and', items: [{ column: 'price', op: 'contains', value: '9', to: null, values: null }] },
});
check('set_advanced_filter(2.2.0): 数の列に「含む」は何も変えずに理由', advancedBad.ok === false && (await page.evaluate(() => window.__grid.getState().filters.advancedFilter?.join)) === 'or', advancedBad);
const advancedClear = await run(page, 'audit_set_advanced_filter', { filter: null });
await waitIdle(page, 300);
check(
  'set_advanced_filter(2.2.0): filter: null で外す → 60 行',
  advancedClear.ok === true && advancedClear.rowCounts?.shown === 60 && (await page.evaluate(() => window.__grid.getState().filters.advancedFilter ?? null)) === null,
  advancedClear,
);
await page.evaluate(() => window.__setProps({ enableAdvancedFilter: false }));
await waitIdle(page, 200);

// ページ送り。
const pageOff = await run(page, 'audit_set_page', { page: 2, pageSize: null });
check('set_page(2.2.0): ページ送りの無い表は { ok: false }', pageOff.ok === false && /not split into pages/.test(pageOff.error), pageOff);
await page.evaluate(() => window.__setProps({ pagination: { pageSize: 20 } }));
await waitIdle(page, 300);
const page2nd = await run(page, 'audit_set_page', { page: 2, pageSize: null });
await waitIdle(page, 300);
const pageInfo = await page.evaluate(() => window.__grid.getPageInfo());
const pageKeys = await renderedKeys(page);
check(
  'set_page(2.2.0): 2 ページ目 → 表は 21〜40・getPageInfo() と結果が同じ',
  page2nd.ok === true && page2nd.page?.page === 2 && page2nd.page?.pageCount === 3 && pageInfo.page === 1 && pageKeys[0] === '21' && pageKeys[pageKeys.length - 1] === '40',
  { page2nd, pageInfo, first: pageKeys[0], last: pageKeys[pageKeys.length - 1] },
);
const pageView = await run(page, 'audit_get_view', {});
check('get_view(2.2.0): view.page は 1 から数える', pageView.view?.page?.page === 2 && pageView.view?.page?.pageSize === 20 && pageView.features?.pagination === true, pageView.view?.page);
const pageSize = await run(page, 'audit_set_page', { page: null, pageSize: 50 });
await waitIdle(page, 300);
check('set_page(2.2.0): 1 ページの行の数を 50 に → 2 ページ', pageSize.ok === true && pageSize.page?.pageSize === 50 && pageSize.page?.pageCount === 2, pageSize);
const pageBad = await run(page, 'audit_set_page', { page: 0, pageSize: null });
check('set_page(2.2.0): 0 ページは { ok: false }', pageBad.ok === false, pageBad);
await page.evaluate(() => window.__setProps({ pagination: false }));
await waitIdle(page, 300);

// 行の選択。
await clearEvents(page);
const selectSet = await run(page, 'audit_select_rows', { action: 'set', keys: [1, 2, '3'] });
await waitIdle(page, 200);
const checkedRows = () =>
  page.evaluate(() =>
    [...document.querySelectorAll('.ssg-body-row[data-pane="center"][aria-selected="true"]')].map((row) => row.getAttribute('data-row-key')),
  );
check(
  'select_rows(2.2.0): set の 3 行(文字で書いた数のキーも)→ チェック 3・行の aria-selected・onRowSelectionChange',
  selectSet.ok === true && selectSet.selected === 3 && (await checkedRows()).join(',') === '1,2,3' && (await events(page, 'onRowSelectionChange')).length >= 1,
  { selectSet, checked: await checkedRows() },
);
const selectAdd = await run(page, 'audit_select_rows', { action: 'add', keys: [3, 4, 9999] });
check('select_rows(2.2.0): add は 4 を足し、3 は unchanged・9999 は notFound', selectAdd.ok === true && selectAdd.selected === 4 && JSON.stringify(selectAdd.unchanged) === '[3]' && JSON.stringify(selectAdd.notFound) === '[9999]', selectAdd);
const selectRemove = await run(page, 'audit_select_rows', { action: 'remove', keys: [1] });
check('select_rows(2.2.0): remove で 1 を外す → 3', selectRemove.ok === true && selectRemove.selected === 3, selectRemove);
await run(page, 'audit_set_view', { ...resetView, filters: [{ column: 'category', op: 'in', value: null, values: ['A'], to: null, join: null }] });
await waitIdle(page, 300);
const selectAll = await run(page, 'audit_select_rows', { action: 'all', keys: null });
await waitIdle(page, 200);
const allCount = await page.evaluate(() => window.__grid.getRowCounts().shown);
const checkedInView = (await checkedRows()).length;
// 変更(実アプリの点検 D1-08): 絞り込みで残った行だけに置き換える(隠れた行のチェック 2・3・4 は外す)。
const selectedAfterAll = await page.evaluate(() => window.__grid.getSelectedRowKeys().length);
check(
  'select_rows(2.2.0): all は絞り込みで残った行(カテゴリ A の 15 行)だけに置き換え、隠れた行のチェックは外す',
  selectAll.ok === true && allCount === 15 && selectAll.selected === 15 && checkedInView === 15 && selectedAfterAll === 15,
  { selectAll, allCount, checkedInView, selectedAfterAll },
);
const selectNone = await run(page, 'audit_select_rows', { action: 'none', keys: null });
await waitIdle(page, 200);
check('select_rows(2.2.0): none で全部外す', selectNone.ok === true && selectNone.selected === 0 && (await checkedRows()).length === 0, selectNone);
await run(page, 'audit_set_view', resetView);
await waitIdle(page, 300);

// 未保存の変更を読む・戻す(confirm を通る)。
const savedNames = await page.evaluate(() => window.__rows().slice(0, 2).map((row) => row.name));
await run(page, 'audit_set_cells', {
  edits: [
    { rowKey: 1, column: 'name', value: '変えた 1' },
    { rowKey: 2, column: 'name', value: '変えた 2' },
  ],
});
await waitIdle(page, 250);
const readChanges = await run(page, 'audit_read_changes', { start: 0, count: 10 });
check(
  'read_changes(2.2.0): 2 行・セルの保存した値と今の値',
  readChanges.ok === true &&
    readChanges.changed?.length === 2 &&
    readChanges.changed[0]?.key === 1 &&
    readChanges.changed[0]?.cells?.[0]?.column === 'name' &&
    readChanges.changed[0]?.cells?.[0]?.saved === savedNames[0] &&
    readChanges.changed[0]?.cells?.[0]?.now === '変えた 1' &&
    readChanges.more === false,
  readChanges,
);
await setupTools(page, '{ confirm: (request) => { window.__confirmRequest = request; return true; } }');
const revertOne = await run(page, 'audit_revert_changes', { rowKeys: [1] });
await waitIdle(page, 250);
const revertRequest = await page.evaluate(() => window.__confirmRequest);
const afterRevertOne = await page.evaluate(() => window.__rows().slice(0, 2).map((row) => row.name));
check(
  'revert_changes(2.2.0): confirm の要求(tool・summary・rowKeys)→ 行 1 だけ戻る',
  revertOne.ok === true &&
    revertOne.reverted === 1 &&
    revertOne.undoable === true &&
    revertRequest?.tool === 'audit_revert_changes' &&
    revertRequest?.summary === '1 行の未保存の変更を元に戻します' &&
    JSON.stringify(revertRequest?.rowKeys) === '[1]' &&
    afterRevertOne[0] === savedNames[0] &&
    afterRevertOne[1] === '変えた 2',
  { revertOne, revertRequest: revertRequest && { tool: revertRequest.tool, summary: revertRequest.summary, rowKeys: revertRequest.rowKeys }, afterRevertOne },
);
const markAfterRevert = await cellByKey(page, 1, 'name');
const markKept = await cellByKey(page, 2, 'name');
check('revert_changes(2.2.0): 戻した行の未保存の印は消え、ほかの行は残る', markAfterRevert?.unsaved === false && markKept?.unsaved === true, { markAfterRevert, markKept });
await cell(page, 0, 'id').click();
await page.keyboard.press(`${modifier}+z`);
await waitIdle(page, 250);
check('revert_changes(2.2.0): 本物の Ctrl+Z 1 回で戻した変更が戻る', (await page.evaluate(() => window.__rows()[0].name)) === '変えた 1', await page.evaluate(() => window.__rows()[0].name));
await setupTools(page, '{ confirm: () => false }');
const revertDeclined = await run(page, 'audit_revert_changes', { rowKeys: null });
check('revert_changes(2.2.0): confirm が false なら戻さない', revertDeclined.ok === false && (await page.evaluate(() => window.__grid.getChanges().rowCount)) === 2, revertDeclined);
await setupTools(page);
const revertAll = await run(page, 'audit_revert_changes', { rowKeys: null });
await waitIdle(page, 250);
const afterRevertAll = await page.evaluate(() => ({ names: window.__rows().slice(0, 2).map((row) => row.name), changes: window.__grid.getChanges().rowCount }));
check(
  'revert_changes(2.2.0): rowKeys: null で全部戻る',
  revertAll.ok === true && revertAll.reverted === 2 && afterRevertAll.changes === 0 && afterRevertAll.names.join() === savedNames.join(),
  { revertAll, afterRevertAll },
);
const revertNothing = await run(page, 'audit_revert_changes', { rowKeys: null });
check('revert_changes(2.2.0): 戻す変更が無いときは reverted: 0', revertNothing.ok === true && revertNothing.reverted === 0, revertNothing);

// 列の固定と並び(allowColumnLayout)。
const layoutDenied = await run(page, 'audit_set_view', { ...resetView, mode: 'refine', pin: [{ column: 'name', side: 'left' }], order: null });
check('set_view(2.2.0): allowColumnLayout が無ければ固定と並びを断る', layoutDenied.ok === false && /not allowed/.test(layoutDenied.error), layoutDenied);
await setupTools(page, '{ allowColumnLayout: true }');
await clearEvents(page);
const pinned = await run(page, 'audit_set_view', { mode: 'refine', filters: [], sort: null, search: null, hide: [], show: [], pin: [{ column: 'name', side: 'left' }], order: null });
await waitIdle(page, 300);
const namePane = await page.evaluate(() => document.querySelector('.ssg-header-cell[data-ssg-col-key="name"]')?.closest('[data-pane]')?.getAttribute('data-pane'));
check(
  'set_view(2.2.0): 名前の列を左に固定 → 見出しが左のペイン・onColumnsChange',
  pinned.ok === true && pinned.changed === true && namePane === 'left' && (await events(page, 'onColumnsChange')).length >= 1,
  { pinned, namePane },
);
const ordered = await run(page, 'audit_set_view', { mode: 'refine', filters: [], sort: null, search: null, hide: [], show: [], pin: [{ column: 'name', side: 'none' }], order: ['price', 'qty'] });
await waitIdle(page, 300);
const headerOrder = await page.evaluate(() =>
  [...document.querySelectorAll('[data-pane="center"] .ssg-header-cell[data-ssg-col-key]')].map((element) => element.getAttribute('data-ssg-col-key')),
);
check(
  'set_view(2.2.0): 固定を外し、単価を数量より前へ',
  ordered.ok === true && headerOrder.indexOf('price') !== -1 && headerOrder.indexOf('price') < headerOrder.indexOf('qty') && headerOrder.includes('name'),
  { ordered, headerOrder },
);
const layoutView = await run(page, 'audit_get_view', {});
check('get_view(2.2.0): view.columnLayout に並びと固定', Array.isArray(layoutView.view?.columnLayout?.order) || layoutView.view?.columnLayout?.pinnedLeft !== undefined, layoutView.view?.columnLayout);
await setupTools(page);

// ───────────────────────── WebMCP ─────────────────────────
const webMcp = await page.evaluate(async () => {
  const none = await window.__agent.registerGridAgentTools(window.__agentTools);
  const registry = new Map();
  document.modelContext = {
    registerTool(tool, options) {
      if (registry.has(tool.name)) throw new Error('duplicate');
      registry.set(tool.name, tool);
      options?.signal?.addEventListener('abort', () => registry.delete(tool.name));
    },
  };
  const controller = new AbortController();
  const ok = await window.__agent.registerGridAgentTools(window.__agentTools, { signal: controller.signal });
  const registered = [...registry.keys()];
  const annotations = registry.get('audit_read_rows')?.annotations;
  const viaAgent = await registry.get('audit_get_view').execute({}, { signal: new AbortController().signal });
  controller.abort();
  const left = registry.size;
  // 同じ名前の道具が 1 つでもあれば、この呼び出しで登録した道具をまとめて外して false(別の表の道具が混ざらない)。
  registry.set('audit_set_view', { name: 'audit_set_view', other: true });
  const rolledBack = await window.__agent.registerGridAgentTools(window.__agentTools, { signal: new AbortController().signal });
  const afterRollback = [...registry.keys()];
  delete document.modelContext;
  return { none, ok, registered, annotations, viaAgent: { ok: viaAgent.ok, shown: viaAgent.rowCounts?.shown }, left, rolledBack, afterRollback };
});
check('WebMCP: document.modelContext の無いページでは false', webMcp.none === false, webMcp.none);
check('WebMCP: 13 の道具を登録して true・注釈つき', webMcp.ok === true && webMcp.registered.length === 13 && webMcp.annotations?.untrustedContentHint === true, webMcp);
check('WebMCP: エージェントから呼んだ道具が表を読む・abort で外れる', webMcp.viaAgent.ok === true && webMcp.viaAgent.shown === 60 && webMcp.left === 0, webMcp);
check('WebMCP: 同じ名前の道具があると、登録した道具をまとめて外して false', webMcp.rolledBack === false && JSON.stringify(webMcp.afterRollback) === JSON.stringify(['audit_set_view']), {
  rolledBack: webMcp.rolledBack,
  afterRollback: webMcp.afterRollback,
});

// ───────────────────────── 失敗の形 ─────────────────────────
const failures = await page.evaluate(async () => {
  const tools = window.__agentTools;
  const empty = window.__agent.createGridAgentTools({ grid: () => null, columns: window.__columns(), editCells: true });
  return {
    broken: await tools.execute('audit_set_cells', '{broken'),
    unknown: await tools.execute('audit_nope', {}),
    array: await tools.execute('audit_go_to_row', []),
    noGrid: await empty.execute('grid_get_view', {}),
  };
});
check(
  '壊れた入力・無い道具・表が無いときは { ok: false, error }(throw しない)',
  Object.values(failures).every((output) => output.ok === false && typeof output.error === 'string'),
  failures,
);
const calls = await page.evaluate(() => window.__agentCalls);
check('onToolCall は道具を呼ぶたびに呼ばれる(無い道具の名前は呼ばない)', Array.isArray(calls) && calls.includes('audit_get_view') && calls.includes('audit_set_cells') && !calls.includes('audit_nope'), calls);

// 同じ名前の登録の失敗(上のまとめて外す確かめ)は開発時に警告する。
const unexpected = unexpectedPageErrors(pageErrors, ['registerGridAgentTools']);
check('ページのエラーが無い', unexpected.length === 0, unexpected);
await close();

// ───────────────────────── 2.2.0: メモの書き込み・行の追加と削除 ─────────────────────────
{
  const rw = await open('basic', { query: 'n=30&tc=rows' });
  const p = rw.page;
  // メモを書ける表にする(アプリが onCellNotesChange の next を cellNotes へ入れる)。
  await p.evaluate(() => {
    window.__notes = [{ rowKey: 3, columnKey: 'note', text: '前からのメモ' }];
    window.__noteChanges = 0;
    window.__setProps({
      cellNotes: window.__notes,
      onCellNotesChange: (next) => {
        window.__notes = next;
        window.__noteChanges += 1;
        window.__setProps({ cellNotes: next });
      },
    });
  });
  await waitIdle(p, 250);
  const rwNames = await setupTools(p, '{ editNotes: true, addRows: true, deleteRows: true, confirm: (request) => { (window.__confirms ??= []).push(request); return true; } }');
  check(
    '道具(2.2.0 PR 2): set_notes / add_rows / delete_rows を許すと 16 の道具',
    rwNames.length === 16 && ['audit_set_notes', 'audit_add_rows', 'audit_delete_rows'].every((name) => rwNames.includes(name)),
    rwNames,
  );
  const rwAnnotations = await p.evaluate(() => Object.fromEntries(window.__agentTools.tools.map((tool) => [tool.name, tool.annotations])));
  check(
    '道具(2.2.0 PR 2): 3 つとも書く道具の注釈(consequentialHint)・delete_rows は untrustedContentHint',
    ['audit_set_notes', 'audit_add_rows', 'audit_delete_rows'].every((name) => rwAnnotations[name]?.readOnlyHint === false && rwAnnotations[name]?.consequentialHint === true) &&
      rwAnnotations.audit_delete_rows?.untrustedContentHint === true,
    rwAnnotations,
  );
  const caps = await p.evaluate(() => window.__grid.getCapabilities());
  check('getCapabilities(2.2.0 PR 2): insertRows / deleteRows / cellNotes / editNotes が true', caps.insertRows && caps.deleteRows && caps.cellNotes && caps.editNotes, caps);

  // ── set_notes
  const notesResult = await run(p, 'audit_set_notes', {
    notes: [
      { rowKey: 1, column: 'name', text: 'AI のメモ' },
      { rowKey: 3, column: 'note', text: '書き換えた' },
      { rowKey: 2, column: 'secret', text: '見せない列' },
    ],
  });
  await waitIdle(p, 250);
  const notesConfirm = await p.evaluate(() => window.__confirms?.at(-1));
  const noteMarks = await p.evaluate(() => ({
    name1: document.querySelector('.ssg-body-row[data-row-key="1"] .ssg-body-cell[data-ssg-col-key="name"]')?.classList.contains('ssg-body-cell--has-note'),
    note3: document.querySelector('.ssg-body-row[data-row-key="3"] .ssg-body-cell[data-ssg-col-key="note"]')?.classList.contains('ssg-body-cell--has-note'),
    changes: window.__noteChanges,
    notes: window.__grid.getCellNotes().map((note) => `${note.rowKey}:${note.columnKey}:${note.text}`).sort(),
  }));
  check(
    'set_notes: confirm の要求に前と後 → 2 件書き、見せない列は noColumn で飛ばす',
    notesResult.ok === true && notesResult.written === 2 && notesResult.skipped?.length === 1 && notesConfirm?.tool === 'audit_set_notes' && notesConfirm?.notes?.length === 2,
    { notesResult, notesConfirm },
  );
  check(
    'set_notes: 表にメモの印・onCellNotesChange は 2 回・getCellNotes() に 2 件',
    noteMarks.name1 === true && noteMarks.note3 === true && noteMarks.changes === 2 && noteMarks.notes.join('|') === '1:name:AI のメモ|3:note:書き換えた',
    noteMarks,
  );
  const readNotes = await run(p, 'audit_read_rows', { start: 0, count: 5, columns: ['id', 'name', 'note'] });
  check(
    'read_rows(2.2.0 PR 2): 行ごとの notes に画面で書いたメモ',
    readNotes.ok === true && JSON.stringify(readNotes.rows?.[0]?.notes ?? null).includes('AI のメモ') && JSON.stringify(readNotes.rows?.[2]?.notes ?? null).includes('書き換えた'),
    readNotes.rows?.slice(0, 3),
  );
  const removeNote = await run(p, 'audit_set_notes', { notes: [{ rowKey: 1, column: 'name', text: '' }] });
  await waitIdle(p, 250);
  const afterRemove = await p.evaluate(() => ({
    mark: document.querySelector('.ssg-body-row[data-row-key="1"] .ssg-body-cell[data-ssg-col-key="name"]')?.classList.contains('ssg-body-cell--has-note'),
    count: window.__grid.getCellNotes().length,
  }));
  check('set_notes: 空の文字でメモを消す(印も消える)', removeNote.ok === true && removeNote.written === 1 && afterRemove.mark === false && afterRemove.count === 1, { removeNote, afterRemove });

  // ── add_rows
  await clearEvents(p);
  const added = await run(p, 'audit_add_rows', {
    rows: [
      { cells: [{ column: 'name', value: 'AI が足した 1' }, { column: 'qty', value: '１２' }] },
      { cells: [{ column: 'name', value: 'AI が足した 2' }, { column: 'secret', value: 'x' }] },
    ],
    before: null,
    after: 2,
  });
  await waitIdle(p, 300);
  const addConfirm = await p.evaluate(() => window.__confirms?.at(-1));
  const afterAdd = await p.evaluate(() => {
    const rows = window.__rows();
    const index = rows.findIndex((row) => row.id === 2);
    return {
      next: rows.slice(index + 1, index + 3).map((row) => `${row.name}/${row.qty}`),
      length: rows.length,
      changes: window.__grid.getChanges(),
    };
  });
  const addedKeys = added.rowKeys ?? [];
  const firstAdded = addedKeys.length > 0 ? await cellByKey(p, addedKeys[0], 'name') : null;
  const addedHeader = addedKeys.length > 0
    ? await p.evaluate((key) => document.querySelector(`.ssg-body-row[data-row-key="${key}"] .ssg-row-header-cell`)?.classList.contains('ssg-row-header-cell--added') ?? null, addedKeys[0])
    : null;
  check(
    'add_rows: confirm の要求に足す行の値 → 行 2 の後に 2 行(全角の数は数に)・見せない列は飛ばす',
    added.ok === true && added.added === 2 && addConfirm?.tool === 'audit_add_rows' && addConfirm?.rows?.length === 2 &&
      afterAdd.next.join('|') === 'AI が足した 1/12|AI が足した 2/' + String(afterAdd.next[1]?.split('/')[1] ?? '') && afterAdd.length === 32 && (added.skipped ?? []).length >= 1,
    { added, addConfirm: addConfirm && { tool: addConfirm.tool, summary: addConfirm.summary, rows: addConfirm.rows }, afterAdd },
  );
  const activeAfterAdd = (await events(p, 'onActiveCellChange')).at(-1)?.payload;
  check(
    'add_rows: onRowsChange は 1 回・追加の印・足した最初の行を選んで見せる',
    (await events(p, 'onRowsChange')).length === 1 && afterAdd.changes.addedCount === 2 && String(activeAfterAdd?.rowKey) === String(addedKeys[0]) && firstAdded?.inView === true && addedHeader === true,
    { onRowsChange: (await events(p, 'onRowsChange')).length, addedCount: afterAdd.changes.addedCount, activeAfterAdd, firstAdded, addedHeader },
  );
  await cell(p, 0, 'id').click();
  await p.keyboard.press(`${modifier}+z`);
  await waitIdle(p, 300);
  const afterAddUndo = await p.evaluate(() => ({ length: window.__rows().length, added: window.__grid.getChanges().addedCount }));
  check('add_rows: 本物の Ctrl+Z 1 回で足した 2 行が消える', afterAddUndo.length === 30 && afterAddUndo.added === 0, afterAddUndo);
  const both = await run(p, 'audit_add_rows', { rows: [{ cells: [] }], before: 1, after: 2 });
  check('add_rows: before と after の両方は断る', both.ok === false && typeof both.error === 'string', both);

  // ── delete_rows
  // ハーネスの行は見せない列(secret)にどの行も値がある。見せない列に値のある行は消さない決まりなので、先に空にする。
  await p.evaluate(() => window.__setRows(window.__rows().map((row) => ({ ...row, secret: '' }))));
  await waitIdle(p, 250);
  await clearEvents(p);
  const deleted = await run(p, 'audit_delete_rows', { rowKeys: [4, 5] });
  await waitIdle(p, 300);
  const deleteConfirm = await p.evaluate(() => window.__confirms?.at(-1));
  const afterDelete = await p.evaluate(() => ({ ids: window.__rows().slice(0, 5).map((row) => row.id), length: window.__rows().length }));
  check(
    'delete_rows: confirm の要求(rowKeys と行の値)→ 行 4・5 が消え、消した行の値を返す',
    deleted.ok === true && deleted.deleted === 2 && deleteConfirm?.tool === 'audit_delete_rows' && deleteConfirm?.rowKeys?.join() === '4,5' &&
      afterDelete.ids.join() === '1,2,3,6,7' && afterDelete.length === 28 && deleted.rows?.length === 2 && (await events(p, 'onRowsChange')).length === 1,
    { deleted, afterDelete },
  );
  check('delete_rows: 4・5 の行が表に描かれていない', (await cellByKey(p, 4, 'name')) === null && (await cellByKey(p, 5, 'name')) === null, null);
  await cell(p, 0, 'id').click();
  await p.keyboard.press(`${modifier}+z`);
  await waitIdle(p, 300);
  const afterDeleteUndo = await p.evaluate(() => window.__rows().slice(0, 6).map((row) => row.id).join());
  check('delete_rows: 本物の Ctrl+Z 1 回で 2 行が戻る', afterDeleteUndo === '1,2,3,4,5,6', afterDeleteUndo);
  // 見せない列(secret)に値のある行は消さない。
  await p.evaluate(() => window.__setRows(window.__rows().map((row) => (row.id === 7 ? { ...row, secret: '見せない値' } : row))));
  await waitIdle(p, 250);
  const hiddenDelete = await run(p, 'audit_delete_rows', { rowKeys: [7] });
  check(
    'delete_rows: 見せない列に値のある行は消さない',
    (hiddenDelete.ok === false || hiddenDelete.deleted === 0) && (await p.evaluate(() => window.__rows().some((row) => row.id === 7))),
    hiddenDelete,
  );
  await setupTools(p, '{ editNotes: true, addRows: true, deleteRows: true, confirm: () => false }');
  const declinedDelete = await run(p, 'audit_delete_rows', { rowKeys: [1] });
  check('delete_rows: confirm が false なら消さない', declinedDelete.ok === false && (await p.evaluate(() => window.__rows()[0].id)) === 1, declinedDelete);

  // ── readOnly の間
  await setupTools(p, '{ editNotes: true, addRows: true, deleteRows: true }');
  await p.evaluate(() => window.__setProps({ readOnly: true }));
  await waitIdle(p, 250);
  const lockedAdd = await run(p, 'audit_add_rows', { rows: [{ cells: [] }], before: null, after: null });
  const lockedDelete = await run(p, 'audit_delete_rows', { rowKeys: [1] });
  const lockedCaps = await p.evaluate(() => {
    const capabilities = window.__grid.getCapabilities();
    return { insertRows: capabilities.insertRows, deleteRows: capabilities.deleteRows, readOnly: capabilities.readOnly, insert: window.__grid.insertRows({ dryRun: true }).reason };
  });
  check(
    'readOnly(2.2.0 PR 2): add_rows / delete_rows は断り、getCapabilities の insertRows / deleteRows は true のまま・insertRows の理由は readOnly',
    lockedAdd.ok === false && lockedDelete.ok === false && lockedCaps.insertRows === true && lockedCaps.deleteRows === true && lockedCaps.readOnly === true && lockedCaps.insert === 'readOnly' &&
      (await p.evaluate(() => window.__rows().length)) === 30,
    { lockedAdd, lockedDelete, lockedCaps },
  );
  await p.screenshot({ path: `${OUT}agent-tools-rows-${FRAMEWORK}-${BROWSER}.png` });
  const rwUnexpected = unexpectedPageErrors(rw.pageErrors);
  check('メモ・行の追加と削除のページのエラーが無い', rwUnexpected.length === 0, rwUnexpected);
  await rw.close();
}

// ───────────────────────── 2.2.0: ツリーデータ・行グルーピング・展開行・列のグループ ─────────────────────────
{
  const tree = await open('tree', { query: 'n=60', viewport: { width: 1400, height: 800 } });
  await setupTools(tree.page);
  const treeView = await run(tree.page, 'audit_get_view', {});
  check('get_view(2.2.0 / ツリー): features.treeData・view.treeRows の閉じた数', treeView.features?.treeData === true && treeView.view?.treeRows?.closed === 0, { features: treeView.features, treeRows: treeView.view?.treeRows });
  const treeRead = await run(tree.page, 'audit_read_rows', { start: 0, count: 20, columns: ['name'] });
  const treeExpected = await tree.page.evaluate((keys) => keys.map((key) => ({ level: window.__treeLevel(Number(key)), parent: window.__treeParent(Number(key)) })), (treeRead.rows ?? []).map((row) => row.key));
  check(
    'read_rows(2.2.0 / ツリー): 行の tree(level・parent・children・open)が木の形と同じ',
    treeRead.ok === true &&
      treeRead.rows?.length === 20 &&
      treeRead.rows.every((row, index) => row.tree?.level === treeExpected[index].level && (row.tree?.parent ?? null) === treeExpected[index].parent) &&
      treeRead.rows[0].tree?.children === true &&
      treeRead.rows[0].tree?.open === true &&
      treeRead.rows[1].tree?.children === false,
    { rows: treeRead.rows?.slice(0, 13).map((row) => ({ key: row.key, tree: row.tree })), expected: treeExpected.slice(0, 13) },
  );
  const treeClose = await run(tree.page, 'audit_open_rows', { target: 'treeRows', open: false, keys: null, column: null });
  await waitIdle(tree.page, 300);
  // rowCounts.shown は閉じた親の下の行も数える(getRowCounts と同じ)ので、表に描いた行で見る。
  const closedTreeRows = await tree.page.evaluate(() => window.__grid.getState().closedTreeRows ?? []);
  check(
    'open_rows(2.2.0 / ツリー): すべて閉じる → 表は一番上の 1 行・getState().closedTreeRows(子を持つ 6 行)',
    treeClose.ok === true && treeClose.changed === 6 && closedTreeRows.length === 6 && (await renderedKeys(tree.page)).join(',') === '1',
    { treeClose, closedTreeRows, keys: await renderedKeys(tree.page) },
  );
  const treeOpen = await run(tree.page, 'audit_open_rows', { target: 'treeRows', open: true, keys: [11], column: null });
  await waitIdle(tree.page, 300);
  const treeKeys = await renderedKeys(tree.page);
  check(
    'open_rows(2.2.0 / ツリー): 行 11 を開くと親の 1 も開く → 表は 24 行(12 は見え、22 は見えない)',
    treeOpen.ok === true && treeOpen.changed === 1 && treeKeys.length === 24 && treeKeys.includes('12') && !treeKeys.includes('22'),
    { treeOpen, treeKeys },
  );
  const treeMissing = await run(tree.page, 'audit_open_rows', { target: 'treeRows', open: true, keys: [9999], column: null });
  check('open_rows(2.2.0 / ツリー): 無い行のキーは unchanged', treeMissing.ok === true && treeMissing.changed === 0 && JSON.stringify(treeMissing.unchanged) === '[9999]', treeMissing);
  const noGroups = await run(tree.page, 'audit_open_rows', { target: 'groups', open: true, keys: null, column: null });
  check('open_rows(2.2.0 / ツリー): 行グルーピングの無い表の groups は { ok: false }', noGroups.ok === false && typeof noGroups.error === 'string', noGroups);
  const treeUnexpected = unexpectedPageErrors(tree.pageErrors);
  check('ツリー: ページのエラーが無い', treeUnexpected.length === 0, treeUnexpected);
  await tree.close();
}
{
  const grouping = await open('grouping', { query: 'n=60' });
  await setupTools(grouping.page);
  const groupView = await run(grouping.page, 'audit_get_view', {});
  const groups = groupView.view?.rowGroups?.groups ?? [];
  check(
    'get_view(2.2.0 / 行グルーピング): view.rowGroups にグループの道筋・列・行の数・開閉',
    groupView.features?.rowGroups === true && groups.length > 0 && groups.every((group) => typeof group.path === 'string' && typeof group.rows === 'number' && typeof group.open === 'boolean'),
    groups.slice(0, 4),
  );
  const groupRead = await run(grouping.page, 'audit_read_rows', { start: 0, count: 5, columns: ['name'] });
  check('read_rows(2.2.0 / 行グルーピング): 行に group(2 段の道筋)', groupRead.ok === true && groupRead.rows?.length > 0 && groupRead.rows.every((row) => typeof row.group === 'string' && row.group.includes('›')), groupRead.rows);
  const groupCloseAll = await run(grouping.page, 'audit_open_rows', { target: 'groups', open: false, keys: null, column: null });
  await waitIdle(grouping.page, 300);
  const collapsed = await grouping.page.evaluate(() => [...document.querySelectorAll('[aria-expanded]')].filter((element) => element.closest('.ssg-body-row')).map((element) => element.getAttribute('aria-expanded')));
  check('open_rows(2.2.0 / 行グルーピング): すべて閉じる → 表のグループの印はすべて閉じた形', groupCloseAll.ok === true && groupCloseAll.changed > 0 && collapsed.length > 0 && collapsed.every((value) => value === 'false'), { groupCloseAll, collapsed: collapsed.slice(0, 6) });
  const firstLeaf = groups.find((group) => group.path.includes('›'));
  const groupOpen = await run(grouping.page, 'audit_open_rows', { target: 'groups', open: true, keys: [firstLeaf?.path ?? ''], column: null });
  await waitIdle(grouping.page, 300);
  const afterOpen = await run(grouping.page, 'audit_get_view', {});
  const openNow = (afterOpen.view?.rowGroups?.groups ?? []).filter((group) => group.open).map((group) => group.path);
  check(
    'open_rows(2.2.0 / 行グルーピング): 2 段目のグループを開くと上のグループも開く',
    groupOpen.ok === true && openNow.includes(firstLeaf?.path) && openNow.includes(firstLeaf?.path.split(' › ')[0]) && openNow.length === 2,
    { groupOpen, openNow, firstLeaf },
  );
  const groupUnexpected = unexpectedPageErrors(grouping.pageErrors);
  check('行グルーピング: ページのエラーが無い', groupUnexpected.length === 0, groupUnexpected);
  await grouping.close();
}
{
  const detail = await open('detail', { query: 'n=60' });
  await setupTools(detail.page);
  const detailOpen = await run(detail.page, 'audit_open_rows', { target: 'detailRows', open: true, keys: [3, 50], column: null });
  await waitIdle(detail.page, 300);
  const cards = await detail.page.evaluate(() => [...document.querySelectorAll('[data-testid="detail-card"] strong')].map((element) => element.textContent.trim()));
  check(
    'open_rows(2.2.0 / 展開行): 行 3 を開く(50 は開けない行で unchanged)→ 詳細のカード',
    detailOpen.ok === true && detailOpen.changed === 1 && JSON.stringify(detailOpen.unchanged) === '[50]' && cards.includes('詳細 3') && (await detail.page.evaluate(() => window.__grid.getExpandedDetailRowKeys?.())).includes(3),
    { detailOpen, cards },
  );
  const detailView = await run(detail.page, 'audit_get_view', {});
  check('get_view(2.2.0 / 展開行): view.detailRows.open が 1', detailView.view?.detailRows?.open === 1 && detailView.features?.detailRows === true, detailView.view?.detailRows);
  const detailAll = await run(detail.page, 'audit_open_rows', { target: 'detailRows', open: true, keys: null, column: null });
  check('open_rows(2.2.0 / 展開行): すべて開くは { ok: false }(キーを書く)', detailAll.ok === false, detailAll);
  const detailClose = await run(detail.page, 'audit_open_rows', { target: 'detailRows', open: false, keys: null, column: null });
  await waitIdle(detail.page, 300);
  check('open_rows(2.2.0 / 展開行): すべて閉じる → カードが消える', detailClose.ok === true && detailClose.changed === 1 && (await detail.page.locator('[data-testid="detail-card"]').count()) === 0, detailClose);
  const detailUnexpected = unexpectedPageErrors(detail.pageErrors);
  check('展開行: ページのエラーが無い', detailUnexpected.length === 0, detailUnexpected);
  await detail.close();
}
{
  const grouped = await open('groups', { viewport: { width: 1300, height: 640 } });
  // ?s=groups の列のグループ(shared.ts の HARNESS_COLUMN_GROUPS と同じ形)を道具にも渡す。
  await setupTools(
    grouped.page,
    `{ allowColumnLayout: true, columnGroups: [
      { key: 'item', title: '商品', children: ['id', 'name'] },
      { key: 'sales', title: '売上', collapsible: { keep: ['price'] }, children: [{ key: 'amount', title: '金額', children: ['qty', 'price'] }, 'category'] },
      { key: 'info', title: '情報', collapsible: true, children: ['date', 'active', 'note'] },
      { key: 'st', title: '状態の列', children: ['status'] },
    ] }`,
  );
  const groupsView = await run(grouped.page, 'audit_get_view', {});
  check(
    'get_view(2.2.0 / 列のグループ): view.columnGroups は開閉できる 2 つ(売上・情報)',
    JSON.stringify((groupsView.view?.columnGroups ?? []).map((entry) => [entry.key, entry.open])) === JSON.stringify([['sales', true], ['info', true]]),
    groupsView.view?.columnGroups,
  );
  const closeInfo = await run(grouped.page, 'audit_open_rows', { target: 'columnGroups', open: false, keys: ['情報', 'item'], column: null });
  await waitIdle(grouped.page, 300);
  const closedState = await grouped.page.evaluate(() => window.__grid.getState().closedColumnGroups ?? []);
  check(
    'open_rows(2.2.0 / 列のグループ): 名前「情報」で閉じる(開閉の無い item は unchanged)→ getState().closedColumnGroups',
    closeInfo.ok === true && closeInfo.changed === 1 && JSON.stringify(closeInfo.unchanged) === '["item"]' && closedState.includes('info') && (await events(grouped.page, 'onColumnGroupOpenChange')).length >= 1,
    { closeInfo, closedState },
  );
  const openAll = await run(grouped.page, 'audit_open_rows', { target: 'columnGroups', open: true, keys: null, column: null });
  await waitIdle(grouped.page, 300);
  check('open_rows(2.2.0 / 列のグループ): すべて開く', openAll.ok === true && openAll.changed === 1 && (await grouped.page.evaluate(() => window.__grid.getState().closedColumnGroups ?? [])).length === 0, openAll);
  const orderDenied = await run(grouped.page, 'audit_set_view', { mode: 'refine', filters: [], sort: null, search: null, hide: [], show: [], pin: null, order: ['price', 'qty'] });
  check('set_view(2.2.0 / 列のグループ): 列のグループのある表は並べ替えを断り、何も変えない', orderDenied.ok === false && /column groups/.test(orderDenied.error), orderDenied);
  const groupedUnexpected = unexpectedPageErrors(grouped.pageErrors);
  check('列のグループ: ページのエラーが無い', groupedUnexpected.length === 0, groupedUnexpected);
  await grouped.close();
}

// ───────────────────────── 本物の WebMCP(Chromium の --enable-features=WebMCP)─────────────────────────
if (BROWSER === 'chromium') {
  const real = await open('basic', { query: 'n=20&tc=1', args: ['--enable-features=WebMCP'] });
  const result = await real.page.evaluate(async () => {
    const context = document.modelContext;
    if (!context) return { missing: true };
    const tools = window.__agent.createGridAgentTools({
      grid: () => window.__grid,
      columns: window.__columns(),
      name: 'audit',
      readRows: true,
      editCells: true,
      allowRowSelection: true,
    });
    const controller = new AbortController();
    const registered = await window.__agent.registerGridAgentTools(tools, { signal: controller.signal });
    const listed = await context.getTools();
    const byName = Object.fromEntries(listed.map((tool) => [tool.name, tool]));
    const readOutput = await context.executeTool(byName.audit_read_rows, { start: 0, count: 2, columns: ['name'] });
    const writeOutput = await context.executeTool(byName.audit_set_cells, { edits: [{ rowKey: 1, column: 'name', value: 'WebMCP から' }] });
    await new Promise((resolve) => setTimeout(resolve, 100));
    const again = await window.__agent.registerGridAgentTools(tools);
    controller.abort();
    await new Promise((resolve) => setTimeout(resolve, 50));
    const left = (await context.getTools()).map((tool) => tool.name);
    return {
      registered,
      names: listed.map((tool) => tool.name).sort(),
      readAnnotations: byName.audit_read_rows?.annotations,
      writeAnnotations: byName.audit_set_cells?.annotations,
      schema: typeof byName.audit_set_cells?.inputSchema,
      read: typeof readOutput === 'string' ? JSON.parse(readOutput) : readOutput,
      write: typeof writeOutput === 'string' ? JSON.parse(writeOutput) : writeOutput,
      row1: window.__rows()[0].name,
      cell: document.querySelector('.ssg-body-row[data-row-key="1"] .ssg-body-cell[data-ssg-col-key="name"]')?.textContent.trim(),
      again,
      left,
    };
  });
  if (result.missing) {
    skip('本物の WebMCP', 'この Chromium には document.modelContext が無い');
  } else {
    check(
      '本物の WebMCP: 12 の道具を登録し、getTools() に名前と注釈(read_rows は readOnlyHint と untrustedContentHint)',
      result.registered === true &&
        result.names.length === 12 &&
        result.readAnnotations?.readOnlyHint === true &&
        result.readAnnotations?.untrustedContentHint === true &&
        result.writeAnnotations?.readOnlyHint === false,
      result,
    );
    check(
      '本物の WebMCP: executeTool で行を読み、セルに書くと表に入る',
      result.read?.ok === true && result.read.rows?.[0]?.cells?.[0] === 'item-000001' && result.write?.ok === true && result.write.written === 1 && result.row1 === 'WebMCP から' && result.cell === 'WebMCP から',
      { read: result.read?.rows, write: result.write, row1: result.row1, cell: result.cell },
    );
    check('本物の WebMCP: 同じ名前の登録し直しは false(開発時に警告)・abort で外れる', result.again === false && result.left.length === 0, { again: result.again, left: result.left });
  }
  const expectedWarnings = ['registerGridAgentTools'];
  const realUnexpected = unexpectedPageErrors(real.pageErrors, expectedWarnings);
  check('本物の WebMCP: 同じ名前の警告のほかにページのエラーが無い', realUnexpected.length === 0 && real.pageErrors.some((line) => line.includes('registerGridAgentTools')), realUnexpected);
  await real.close();
} else {
  skip('本物の WebMCP', 'Chromium の --enable-features=WebMCP だけで見る');
}
summary();