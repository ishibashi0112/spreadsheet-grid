// 乱数の操作列を React(全部入り)/ React(/lazy)/ Solid / Solid(/lazy)へ同じに当て、行・選択・履歴を比べ、不変条件も見る。
import { chromium } from 'playwright-core';
import { appendFileSync } from 'node:fs';
const [from, to] = (process.argv[2] ?? '0-3').split('-').map(Number);
const STEPS = Number(process.argv[3] ?? 40);
const TARGETS = (process.argv[4] ?? 'react,solid').split(',');
const OUT = process.argv[5] ?? '/tmp/audit28/v1-monkey.log';
const VERBOSE = process.env.VERBOSE === '1';
const out = (...a) => { const s = a.map((x) => (typeof x === 'string' ? x : JSON.stringify(x))).join(' '); console.log(s); appendFileSync(OUT, s + '\n'); };
const rng = (seed) => { let s = (seed * 2654435761) >>> 0 || 1; return () => { s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; }; };
const URLS = { react: 'http://127.0.0.1:5300/', reactlazy: 'http://127.0.0.1:5300/?lazy', solid: 'http://127.0.0.1:5301/', solidlazy: 'http://127.0.0.1:5301/?lazy', solidprod: 'http://127.0.0.1:5302/' };
const browser = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium' });
const pageSetup = async () => {
  window.setup = (variant) => {
    window.nid = 0; window.log2 = [];
    const rows = Array.from({ length: 24 }, (_, i) => ({
      id: i + 1, parentId: i % 4 === 0 ? null : i - (i % 4) + 1, name: 'n' + ((i * 7) % 24), qty: i % 5 === 4 ? null : (i * 13) % 17, cat: ['A', 'B', 'C', ''][i % 4 === 3 ? 3 : (i >> 1) % 3],
      who: i % 6 === 5 ? null : { id: i + 1, name: '人' + (i + 1) }, tags: i % 3 ? ['x', 'y'].slice(0, i % 3) : [], ok: i % 2 === 0, d: `2026-01-${String(i + 1).padStart(2, '0')}`,
      list: [i, i + 1],
    }));
    const O = ['A', 'B', 'C'].map((v) => ({ value: v, label: v + '組' }));
    const columns = [
      { key: 'name', title: '名前', width: 110, editable: true, filterType: 'text', ...(variant === 'span' ? {} : {}) },
      { key: 'qty', title: '数量', width: 80, editable: true, filterType: 'number', editor: { type: 'number' }, aggFunc: 'sum' },
      { key: 'cat', title: '分類', width: 90, editable: true, filterType: 'select', editor: { type: 'select', options: O }, ...(variant === 'group' ? { rowGroup: true } : {}), ...(variant === 'span' ? { spanRows: true } : {}) },
      { key: 'who', title: '人', width: 100, editable: true, valueFormatter: (v) => v?.name ?? '' },
      { key: 'tags', title: 'タグ', width: 100, editable: true, editor: { type: 'select', multiple: true, options: ['x', 'y', 'z'].map((v) => ({ value: v, label: v })) } },
      { key: 'ok', title: '可', width: 60, editable: true, editor: { type: 'checkbox' } },
      { key: 'd', title: '日', width: 110, editable: true, editor: { type: 'date' } },
      { key: 'list', title: '配列', width: 90, editable: true, valueFormatter: (v) => (Array.isArray(v) ? v.join('/') : String(v ?? '')) },
    ];
    const props = {
      rows, columns, rowKeyGetter: (r) => r.id, createRow: () => ({ id: 1000 + ++window.nid, parentId: null, name: '', qty: null, cat: '', who: null, tags: [], ok: false, d: '', list: null }),
      height: 420, trackChanges: { rows: true }, fillHandle: true, enableContextMenu: 'standard', cellNotes: [], onCellNotesChange: () => {}, find: { replace: true }, motion: 'off', animateRows: false,
      onActiveCellChange: (e) => window.log2.push(['act', e?.cell?.rowKey ?? e?.rowKey ?? null]), enableRowSelection: true, enableRowNumbers: true,
      ...(variant === 'group' ? { totalRow: true } : {}), ...(variant === 'tree' ? { treeData: { getParentKey: (r) => r.parentId, column: 'name' } } : {}), ...(variant === 'page' ? { pagination: { pageSize: 7 } } : {}), ...(variant === 'new' ? { newRow: true } : {}),
      ...(variant === 'rowedit' ? { editMode: 'row', validateRow: (r) => (r.name === 'x' ? { name: 'だめ' } : null) } : {}), ...(variant === 'follow' ? { activeCellFollows: 'row' } : {}),
    };
    window.mount('g', props, { lazy: location.search.includes('lazy'), key: window.nid + Math.random() });
  };
  const ser = (v) => JSON.stringify(v);
  window.digest = () => {
    const g = window.grids.g; const h = g.h; if (!h) return 'nohandle';
    const s = h.getState();
    return { rows: g.rowsNow.map((r) => ser([r.id, r.parentId, r.name, r.qty, r.cat, r.who, r.tags, r.ok, r.d, r.list])), act: ser(h.getActiveCell()), sel: ser(h.getSelection()), n: h.getSelectionRanges().length, un: h.canUndo(), re: h.canRedo(), sort: ser(s.sorts ?? s.sort ?? null), filt: ser(s.filters ?? null), ch: (() => { const c = h.getChanges(); return [c.count ?? c.rowCount, c.addedCount, c.removedCount, c.cells?.length ?? c.rows?.length]; })(), ed: document.querySelector('.ssg-cell-editor-input, .ssg-cell-editor input, .ssg-cell-editor') ? 1 : 0, cnt: ser(h.getRowCounts()), pop: document.querySelectorAll('.ssg-menu-panel, .ssg-popover, .ssg-select-editor-popover').length, err: window.errors.filter((e) => !e.includes('値はオブジェクト')).slice(0, 3) };
  };
};
const VARIANTS = ['flat', 'group', 'tree', 'page', 'span', 'new', 'rowedit', 'follow'];
const makeOps = (seed) => {
  const r = rng(seed + 11); for (let i = 0; i < 20; i++) r();
  const pick = (a) => a[Math.floor(r() * a.length)];
  const COLS = ['name', 'qty', 'cat', 'who', 'tags', 'ok', 'd', 'list'];
  const ops = [];
  for (let i = 0; i < STEPS; i++) {
    const p = r();
    const c = () => [Math.floor(r() * 9), pick(COLS)];
    if (p < 0.2) ops.push(['click', ...c(), pick(['', '', '', 'Shift', 'Control'])]);
    else if (p < 0.28) ops.push(['drag', ...c(), ...c()]);
    else if (p < 0.34) ops.push(['fill', Math.floor(r() * 9), pick(COLS), r() < 0.2 ? 'Control' : '']);
    else if (p < 0.58) ops.push(['key', pick(['ArrowDown', 'ArrowUp', 'ArrowLeft', 'ArrowRight', 'Shift+ArrowDown', 'Shift+ArrowRight', 'Enter', 'Shift+Enter', 'Tab', 'Shift+Tab', 'F2', 'Escape', 'Delete', 'Backspace', 'Space', 'Control+Enter', 'Control+a', 'Control+Home', 'Shift+Space', 'Control+Space', 'Control+;', 'Home', 'End'])]);
    else if (p < 0.72) ops.push(['key', pick(['Control+c', 'Control+x', 'Control+v', 'Control+v', 'Control+d', 'Control+r', 'Control+c'])]);
    else if (p < 0.8) ops.push(['key', pick(['Control+z', 'Control+z', 'Control+y'])]);
    else if (p < 0.88) ops.push(['type', pick(['a', '12', 'x', 'B組', '-5', '人3', '2026-03-04', '1/2', 'true'])]);
    else if (p < 0.93) ops.push(['menu', ...c(), Math.floor(r() * 14)]);
    else if (p < 0.96) ops.push(['sort', pick(COLS)]);
    else if (p < 0.98) ops.push(['ext', Math.floor(r() * 24) + 1]);
    else ops.push(['api', pick(['insert', 'delete', 'set', 'revert', 'saved', 'clearFilters', 'collapse', 'expand', 'page'])]);
  }
  return ops;
};
const cellSel = (r, k) => `#g .ssg-body-row[data-row-index="${r}"] .ssg-body-cell[data-ssg-col-key="${k}"], #g .ssg-body-cell[data-ssg-col-key="${k}"][data-row-index="${r}"]`;
const runOps = async (page, ops, variant, expectSteps) => {
  await page.evaluate((v) => { window.errors.length = 0; window.setup(v); }, variant);
  await page.waitForFunction(() => window.grids.g?.h != null && document.querySelector('#g .ssg-body-cell'), null, { timeout: 15000 });
  await page.waitForTimeout(150);
  await page.evaluate(() => navigator.clipboard.writeText(''));
  await page.mouse.move(5, 5);
  const steps = [];
  const box = async (r, k) => page.evaluate((s) => { const e = document.querySelector(s); if (!e) return null; const b = e.getBoundingClientRect(); const x = b.x + 12, y = b.y + b.height / 2; const t = document.elementFromPoint(x, y); return t && (e.contains(t) || t.closest('.ssg-root')) ? { x, y } : null; }, cellSel(r, k));
  for (const op of ops) {
    if (op[0] === 'click') { const b = await box(op[1], op[2]); if (b) { if (op[3]) await page.keyboard.down(op[3]); await page.mouse.click(b.x, b.y); if (op[3]) await page.keyboard.up(op[3]); } }
    else if (op[0] === 'drag') { const a = await box(op[1], op[2]); const b = await box(op[3], op[4]); if (a && b) { await page.mouse.move(a.x, a.y); await page.mouse.down(); await page.mouse.move(b.x, b.y, { steps: 3 }); await page.mouse.up(); } }
    else if (op[0] === 'fill') { const h = await page.evaluate(() => { const e = document.querySelector('#g .ssg-fill-handle'); if (!e) return null; const b = e.getBoundingClientRect(); return b.width ? { x: b.x + b.width / 2, y: b.y + b.height / 2 } : null; }); const b = await box(op[1], op[2]); if (h && b) { await page.mouse.move(h.x, h.y); await page.mouse.down(); if (op[3]) await page.keyboard.down(op[3]); await page.mouse.move(b.x, b.y, { steps: 3 }); await page.mouse.up(); if (op[3]) await page.keyboard.up(op[3]); } }
    else if (op[0] === 'key') await page.keyboard.press(op[1]);
    else if (op[0] === 'type') await page.keyboard.type(op[1]);
    else if (op[0] === 'menu') { const b = await box(op[1], op[2]); if (b) { await page.mouse.click(b.x, b.y, { button: 'right' }); await page.waitForTimeout(40); await page.evaluate((n) => { const items = [...document.querySelectorAll('.ssg-menu-panel [role=menuitem]')].filter((e) => !e.disabled && e.getAttribute('aria-disabled') !== 'true'); if (items.length) { window.log2.push(['menu', n, items.length, n % items.length, items.map((e) => e.textContent).join('|')]); items[n % items.length].click(); } }, op[3]); } }
    else if (op[0] === 'sort') await page.evaluate((k) => { const h = document.querySelector(`#g [data-ssg-col-header="${k}"], #g .ssg-header-cell[data-ssg-col-key="${k}"], #g [role=columnheader][data-ssg-col-key="${k}"]`); (h?.querySelector('.ssg-header-label, .ssg-col-title') ?? h)?.click(); }, op[1]);
    else if (op[0] === 'ext') await page.evaluate((id) => { window.grids.g.setRows((rows) => rows.map((r) => (r.id === id ? { ...r, qty: 777 } : r))); }, op[1]);
    else if (op[0] === 'api') await page.evaluate((k) => { const h = window.grids.g.h; if (k === 'insert') h.insertRows({ values: [{ name: 'ins' }] }); if (k === 'delete') h.deleteRows([h.getRowKey(1)].filter((x) => x !== null)); if (k === 'set') h.setCellValues([{ rowKey: h.getRowKey(2) ?? 1, columnKey: 'name', value: 'api' }]); if (k === 'revert') h.revertChanges(); if (k === 'saved') h.markChangesSaved(); if (k === 'clearFilters') h.applyState({ filters: { columns: {}, columnFilters: {}, globalText: '' }, sorts: [] }); if (k === 'collapse') { h.collapseAllGroups(); h.collapseAllTreeRows(); } if (k === 'expand') { h.expandAllGroups(); h.expandAllTreeRows(); } if (k === 'page') h.setPage(2); }, op[1]);
    await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => requestAnimationFrame(() => setTimeout(r, 5))))));
    steps.push(await page.evaluate(() => window.digest()));
  }
  // 終わり: 開いているものを閉じ、全部元に戻す → 全部やり直す
  for (let i = 0; i < 4; i++) await page.keyboard.press('Escape');
  await page.waitForTimeout(60);
  const end = await page.evaluate(async () => {
    const h = window.grids.g.h; const wait = () => new Promise((r) => setTimeout(r, 12));
    await wait(); const a = window.digest().rows; let n = 0;
    while (h.canUndo() && n < 200) { h.undo(); await wait(); n++; }
    const b = window.digest().rows; let m = 0;
    while (h.canRedo() && m < 200) { h.redo(); await wait(); m++; }
    return { a, b, c: window.digest().rows, n, m, log: window.log2.filter((e) => e[0] === 'menu') };
  });
  return { steps, end };
};
const pages = {};
for (const t of TARGETS) { const ctx = await browser.newContext({ viewport: { width: 1200, height: 800 }, permissions: ['clipboard-read', 'clipboard-write'] }); const page = await ctx.newPage(); page.errs = []; page.on('pageerror', (e) => page.errs.push(e.message.slice(0, 200))); await page.goto(URLS[t]); await page.waitForFunction(() => window.ready === true, null, { timeout: 60000 }); await page.evaluate(pageSetup); pages[t] = page; }
for (let seed = from; seed < to; seed++) {
  const variant = VARIANTS[seed % VARIANTS.length];
  const ops = makeOps(seed);
  const res = {};
  for (const t of TARGETS) {
    pages[t].errs.length = 0;
    try { await pages[t].bringToFront(); res[t] = await runOps(pages[t], ops, variant); } catch (e) { out(`seed ${seed} ${variant} ${t} 例外 ${e.message.slice(0, 200)}`, pages[t].errs.slice(0, 2)); await pages[t].reload(); await pages[t].waitForFunction(() => window.ready === true); await pages[t].evaluate(pageSetup); }
    if (pages[t].errs.length) out(`seed ${seed} ${variant} ${t} PAGEERROR`, pages[t].errs.slice(0, 2));
  }
  // 不変条件
  for (const t of TARGETS) {
    const x = res[t]; if (!x) continue;
    x.steps.forEach((s, i) => { if (s === 'nohandle') return; for (const row of s.rows) { const v = JSON.parse(row); if (row.includes('[object') || (v[5] !== '' && typeof v[5] !== 'object') || (v[9] !== '' && typeof v[9] !== 'object' )) { if (!x.bad) { x.bad = true; out(`seed ${seed} ${variant} ${t} 不変条件 step ${i} ${JSON.stringify(ops[i])} ${row}`); } } } if (s.err.length && !x.er) { x.er = true; out(`seed ${seed} ${variant} ${t} console step ${i} ${JSON.stringify(ops[i])}`, s.err); } });
    if (JSON.stringify(x.end.a) !== JSON.stringify(x.end.c) && x.end.n > 0) out(`seed ${seed} ${variant} ${t} 元に戻す→やり直すで元の行にならない n=${x.end.n} m=${x.end.m}`, x.end.a.filter((v, i) => v !== x.end.c[i]).slice(0, 2), x.end.c.filter((v, i) => v !== x.end.a[i]).slice(0, 2));
  }
  const [t0, ...rest] = TARGETS.filter((t) => res[t]);
  for (const t of rest) {
    const i = res[t0].steps.findIndex((s, k) => JSON.stringify(s) !== JSON.stringify(res[t].steps[k]));
    if (i >= 0) { const a = res[t0].steps[i], b = res[t].steps[i]; const keys = Object.keys(a).filter((k) => JSON.stringify(a[k]) !== JSON.stringify(b[k])); out(`seed ${seed} ${variant} ${t0}≠${t} step ${i} ${JSON.stringify(ops.slice(Math.max(0, i - 3), i + 1))} 違い ${keys.join(',')}`, keys.slice(0, 3).map((k) => (k === 'rows' ? [a.rows.filter((v, q) => v !== b.rows[q]).slice(0, 1), b.rows.filter((v, q) => v !== a.rows[q]).slice(0, 1)] : [a[k], b[k]]))); }
  }
  for (const t of TARGETS) { console.log(t, JSON.stringify(res[t].end.log)); for (const i of (process.env.ST ?? "19,20,21,22").split(",").map(Number)) { const d = res[t].steps[i]; console.log(t, i, JSON.stringify(ops[i]), d.act, d.sel, d.rows.length, d.cnt, d.un, d.re, JSON.stringify(d.ch), d.ed, d.pop, d.sort, d.filt.slice(0,200)); } }
  if (VERBOSE) out(`seed ${seed} ${variant} ok`, res[t0]?.end.n);
}
await browser.close();
out(`done ${from}-${to}`);