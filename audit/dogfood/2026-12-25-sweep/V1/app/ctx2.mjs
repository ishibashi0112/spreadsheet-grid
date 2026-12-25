import { start, done, log, FW } from './h.mjs';
const { page, errs, close } = await start();
const only = process.argv[2]?.split(',');
const res = await page.evaluate(async (only) => {
  const raf = () => new Promise((r) => requestAnimationFrame(() => setTimeout(r, 0)));
  const wait = async (n = 3) => { for (let i = 0; i < n; i++) await raf(); };
  let clip = 'PASTED', rdelay = 0;
  Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { readText: async () => { if (rdelay) await new Promise((r) => setTimeout(r, rdelay)); return clip; }, writeText: async (t) => { clip = t; }, write: async () => {} } });
  const cellEl = (r, k) => [...document.querySelectorAll('#g .ssg-body-cell')].find((e) => e.getAttribute('data-ssg-col-key') === k && (e.getAttribute('data-row-index') ?? e.closest('[data-row-index]')?.getAttribute('data-row-index')) === String(r));
  const fire = (el, type, o = {}) => { const b = el.getBoundingClientRect(); const C = type.startsWith('pointer') ? PointerEvent : MouseEvent; el.dispatchEvent(new C(type, { bubbles: true, cancelable: true, composed: true, clientX: b.x + 10, clientY: b.y + 8, pointerId: 1, pointerType: 'mouse', isPrimary: true, ...o })); };
  const press = (el, o = {}) => { fire(el, 'pointerdown', { buttons: 1, ...o }); fire(el, 'mousedown', { buttons: 1, ...o }); fire(el, 'pointerup', o); fire(el, 'mouseup', o); fire(el, 'click', o); };
  const right = (el) => { fire(el, 'pointerdown', { button: 2, buttons: 2 }); fire(el, 'mousedown', { button: 2, buttons: 2 }); fire(el, 'pointerup', { button: 2 }); fire(el, 'contextmenu', { button: 2 }); };
  const items = () => [...document.querySelectorAll('.ssg-menu-panel [role=menuitem]')];
  const choose = (t) => { const it = items().find((e) => e.textContent.includes(t)); if (!it) return 'none:' + items().map((e) => e.textContent).join('|').slice(0, 60); if (it.disabled) return 'disabled'; press(it); return 'clicked'; };
  const base = () => Array.from({ length: 24 }, (_, i) => ({ id: i + 1, parentId: i % 4 === 0 ? null : i - (i % 4) + 1, name: 'n' + (i + 1), qty: i, cat: ['A', 'B', 'C'][i % 3] }));
  const cols = [{ key: 'name', title: '名前', width: 120, editable: true, filterType: 'text' }, { key: 'qty', title: '数', width: 100, editable: true, filterType: 'number' }, { key: 'cat', title: '分類', width: 100, editable: true, filterType: 'select' }];
  let n = 0; const out = [];
  const run = async (name, extra, col, move, item, opt = {}) => {
    if (only && !only.some((o) => name.includes(o))) return;
    rdelay = opt.rdelay ?? 0; clip = opt.clip ?? 'PASTED';
    window.errors.length = 0;
    if (window.grids.g) { try { window.unmount('g'); } catch {} document.getElementById('g')?.remove(); } const g = window.mount('g', { rows: base(), columns: cols, rowKeyGetter: (r) => r.id, height: 500, enableContextMenu: 'standard', enableRowNumbers: true, createRow: () => ({ id: 900 + ++n, parentId: null, name: 'NEW', qty: 0, cat: '' }), motion: 'off', ...extra }, { key: 'k' + ++n });
    await wait(4);
    if (opt.pre) { await opt.pre(g); await wait(4); }
    const row = opt.row ?? 3;
    if (opt.range) { g.h.selectRange(opt.range); await wait(2); }
    const el = cellEl(row, col); if (!el) { out.push([name, 'no cell']); return; }
    const tgt = el.textContent;
    right(el); await wait(3);
    const opened = items().length > 0;
    if (!opt.moveAfterClick) { await move(g); await wait(4); }
    const before = JSON.parse(JSON.stringify(g.rowsNow));
    const act0 = g.h.getActiveCell();
    const still = items().length > 0;
    const c = choose(item);
    if (opt.moveAfterClick) { await wait(1); await move(g); await wait(3); }
    await new Promise((r) => setTimeout(r, (opt.rdelay ?? 0) + 60)); await wait(3);
    const after = g.rowsNow; const bm = new Map(before.map((r) => [r.id, r])); const am = new Map(after.map((r) => [r.id, r]));
    const diff = [];
    for (const [id, r] of bm) if (!am.has(id)) diff.push('del ' + r.name); else if (JSON.stringify(am.get(id)) !== JSON.stringify(r)) diff.push(`${r.name}→${JSON.stringify(am.get(id))}`);
    for (const [id, r] of am) if (!bm.has(id)) { const i = after.indexOf(r); diff.push(`add@${i} after ${after[i - 1]?.name}`); }
    out.push([name, item, { tgt, opened, still, c, diff, clip, act: act0?.rowIndex ?? act0?.row, st: opt.st ? JSON.stringify(opt.st(g)) : undefined, err: window.errors.filter((e) => !/DevTools/.test(e)).slice(0, 2) }]);
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })); await wait(1);
  };
  const addTop = (g) => g.setRows((p) => [{ id: 500 + ++n, parentId: null, name: 'TOP', qty: 0, cat: 'A' }, ...p]);
  for (const it of ['行を削除', '内容を消す', '上に', 'コピー', '貼り付け']) await run('key', {}, 'name', addTop, it);
  for (const it of ['行を削除', '内容を消す']) await run('nokey', { rowKeyGetter: undefined }, 'name', addTop, it);
  await run('dupkey', { rowKeyGetter: (r) => (r.id % 2 ? 'odd' : r.id) }, 'name', addTop, '行を削除', { row: 4 });
  await run('pageOther', { pagination: { pageSize: 5 } }, 'name', (g) => g.h.setPage(1), '行を削除');
  await run('page2add', { pagination: { pageSize: 5 } }, 'name', addTop, '行を削除', { pre: (g) => g.h.setPage(1), row: 3 });
  await run('page2push', { pagination: { pageSize: 5 } }, 'name', addTop, '行を削除', { pre: (g) => g.h.setPage(1), row: 4 });
  await run('sort', {}, 'name', (g) => g.h.applyState({ sorts: [{ columnKey: 'qty', direction: 'desc' }] }), '行を削除');
  await run('filterOut', {}, 'name', (g) => g.h.applyState({ filters: { globalFilter: 'n1' } }), '行を削除');
  await run('rangeSplit', {}, 'name', (g) => g.setRows((p) => [...p.slice(0, 4), { id: 700, name: 'MID', qty: 0 }, ...p.slice(4)]), '行を削除', { range: { start: { row: 2, col: 0 }, end: { row: 5, col: 1 } } });
  await run('rangeShift', {}, 'name', addTop, '行を削除', { range: { start: { row: 2, col: 0 }, end: { row: 5, col: 1 } } });
  await run('colMove', {}, 'qty', (g) => g.setProps({ columns: [cols[2], cols[0], cols[1]] }), '内容を消す');
  await run('colGone', {}, 'qty', (g) => g.setProps({ columns: [cols[2], cols[0]] }), '内容を消す');
  await run('colGoneFilter', {}, 'qty', (g) => g.setProps({ columns: [cols[2], cols[0]] }), '絞り込', { st: (g) => g.h.getState().filters });
  await run('pasteLate', {}, 'name', addTop, '貼り付け', { rdelay: 300, moveAfterClick: true });
  await run('pasteLateGone', {}, 'name', (g) => g.setRows((p) => p.filter((r) => r.id !== 4)), '貼り付け', { rdelay: 300, moveAfterClick: true });
  await run('pasteLateRange', {}, 'name', addTop, '貼り付け', { rdelay: 300, moveAfterClick: true, clip: 'P1\tQ\nP2\tR', range: { start: { row: 2, col: 0 }, end: { row: 5, col: 1 } } });
  await run('pasteLateSel', {}, 'name', (g) => g.h.setActiveCell({ row: 10, col: 1 }), '貼り付け', { rdelay: 300, moveAfterClick: true });
  await run('pasteLateRO', {}, 'name', (g) => g.setProps({ readOnly: true }), '貼り付け', { rdelay: 300, moveAfterClick: true });
  for (const it of ['内容を消す', '貼り付け', '上に', '切り取り']) await run('ro2', {}, 'name', (g) => g.setProps({ readOnly: true }), it);
  for (const it of ['行を削除', '内容を消す', '上に']) await run('editOff', {}, 'name', (g) => g.setProps({ canEditCell: () => false }), it);
  await run('norowschange', {}, 'name', (g) => g.setProps({ noRowsChange: true }), '行を削除');
  if (!only) return out;
  await run('group', { columns: [{ ...cols[2], rowGroup: true }, cols[0], cols[1]] }, 'name', (g) => g.h.collapseAllGroups?.(), '行を削除');
  await run('groupChange', { columns: [{ ...cols[2], rowGroup: true }, cols[0], cols[1]] }, 'name', (g) => g.setRows((p) => p.map((r) => (r.id === 1 ? { ...r, cat: 'C' } : r))), '行を削除');
  await run('tree', { treeData: { getParentKey: (r) => r.parentId, column: 'name' } }, 'name', (g) => g.h.collapseAllTreeRows(), '行を削除');
  await run('treeTop', { treeData: { getParentKey: (r) => r.parentId, column: 'name' } }, 'name', addTop, '行を削除');
  await run('readOnly', {}, 'name', (g) => g.setProps({ readOnly: true }), '行を削除');
  await run('loading', {}, 'name', (g) => g.setProps({ loading: true }), '行を削除');
  await run('ctxOff', {}, 'name', (g) => g.setProps({ enableContextMenu: false }), '行を削除');
  await run('toServer', {}, 'name', (g) => g.setProps({ dataSource: { getRows: async () => ({ rows: base().reverse(), totalRowCount: 24 }) } }), '内容を消す');
  await run('inplaceReverse(極端)', {}, 'name', (g) => { g.rowsNow.reverse(); g.setRows((p) => [...p]); }, '行を削除');
  return out;
}, only);
for (const r of res) log(...r);
log('errs', errs);
await close(); await done();