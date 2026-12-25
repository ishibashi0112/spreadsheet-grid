import { start, done, log, cell, ms, FW } from './h.mjs';
const { page, errs, close } = await start();
const COLS = `[{ key: 'name', title: '名前', width: 160, editable: true, filterType: 'text' }, { key: 'd', title: '日', width: 130, editable: true, filterType: 'dateSet', editor: { type: 'date', picker: 'calendar' } }, { key: 'cat', title: '分類', width: 100, editable: true, filterType: 'select', editor: { type: 'select', options: ['A','B','C'].map(v => ({ value: v, label: v })) } }, { key: 'qty', title: '数', width: 100, editable: true, filterType: 'custom', filterFn: () => true, renderFilter: window.slot('renderFilter') }]`;
await page.evaluate(() => {
  window.calls = {};
  window.ret = () => undefined;
  window.slot = (n) => (...a) => { window.calls[n] = (window.calls[n] ?? 0) + 1; return window.ret(n, a); };
});
await page.evaluate(`window.mount('g', { rows: makeRows(30), rowKeyGetter: r => r.id, columns: ${COLS}, createRow: () => ({ id: Math.random() }), enableContextMenu: 'standard', cellNotes: [], onCellNotesChange: () => {}, find: { replace: true }, renderCalendar: slot('renderCalendar'), renderCalendarDay: slot('renderCalendarDay'), renderOption: slot('renderOption'), renderMenu: slot('renderMenu'), renderMenuItem: slot('renderMenuItem'), renderNoteEditor: slot('renderNoteEditor'), renderFindBar: slot('renderFindBar') }); 0`);
await ms(page, 500);
const esc = async () => { for (let i = 0; i < 3; i++) { await page.keyboard.press('Escape'); await ms(page, 60); } };
const pops = () => page.evaluate(() => [...document.querySelectorAll('.ssg-date-editor-popover, .ssg-select-editor-popover, .ssg-menu-panel, .ssg-note-editor, .ssg-find-bar, .ssg-filter-popover, [role=listbox]')].map((e) => `${e.className.split(' ')[0]}|${Math.round(e.getBoundingClientRect().width)}x${Math.round(e.getBoundingClientRect().height)}|${(e.textContent ?? '').slice(0, 40)}|b${e.querySelectorAll('button,input,textarea').length}`));
const PLACES = {
  date: async () => { await cell(page, 1, 'd').click(); await page.keyboard.press('F2'); },
  select: async () => { await cell(page, 1, 'cat').click(); await page.keyboard.press('F2'); },
  ctx: async () => { await cell(page, 1, 'name').click({ button: 'right' }); },
  colmenu: async () => { await cell(page, 0, 'name').click(); await page.keyboard.press('Alt+ArrowDown'); },
  note: async () => { await cell(page, 1, 'name').click(); await page.keyboard.press('Shift+F2'); },
  find: async () => { await cell(page, 1, 'name').click(); await page.keyboard.press('Control+f'); },
  filter: async () => { await cell(page, 0, 'qty').click(); await page.keyboard.press('Alt+ArrowDown'); await ms(page, 100); await page.evaluate(() => { window.ret0 = window.ret; }); },
  filterDate: async () => { await page.evaluate(() => window.grids.g.h.openColumnFilter?.('d')); },
};
const RETS = { undefined: 'undefined', null: 'null', false: 'false', true: 'true', zero: '0', empty: "''", text: "'文字'", arr: '[]', fn: '() => null', nan: 'NaN', throws: `(() => { throw new Error('slot ' + n) })()` };
const only = process.argv[2]?.split(',');
for (const [rn, rx] of Object.entries(RETS)) {
  if (only && !only.includes(rn)) continue;
  for (const [pn, fn] of Object.entries(PLACES)) {
    errs.length = 0;
    await page.evaluate(`window.errors.length = 0; window.calls = {}; window.ret = (n) => ${rx}; 0`);
    let r;
    try { await Promise.race([fn(), new Promise((_, j) => setTimeout(() => j(new Error('timeout')), 4000))]); await ms(page, 250); r = await pops(); } catch (e) { r = 'EX ' + e.message.slice(0, 80); }
    const alive = await page.locator('#g .ssg-body-cell').count();
    log(rn, pn, { calls: await page.evaluate(() => window.calls), r, alive, errs: errs.slice(0, 2), w: await page.evaluate(() => window.errors.slice(0, 2).map((s) => s.slice(0, 160))) });
    if (alive === 0) { await page.evaluate(() => 0); await close(); await done(); process.exit(); }
    await page.evaluate(`window.ret = () => undefined; 0`);
    await esc();
  }
}
await close(); await done();