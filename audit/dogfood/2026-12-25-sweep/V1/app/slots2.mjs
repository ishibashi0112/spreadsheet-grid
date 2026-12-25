import { start, done, log, cell, ms, FW } from './h.mjs';
const { page, errs, close } = await start();
await page.evaluate(() => {
  const el = (t, c) => window.V.React ? window.V.React.createElement(t, null, c) : (() => { const e = document.createElement(t); e.textContent = c; return e; })();
  window.el = el;
  window.mode = 0;
});
await page.evaluate(`window.mount('g', { rows: makeRows(30), rowKeyGetter: r => r.id, columns: [
 { key: 'name', title: '名前', width: 160, editable: true, filterType: 'text' },
 { key: 'd', title: '日', width: 130, editable: true, filterType: 'dateSet', editor: { type: 'date', picker: 'calendar' } },
 { key: 'cat', title: '分類', width: 100, editable: true, filterType: 'select', editor: { type: 'select', options: Array.from({length: 300}, (_, i) => ({ value: 'v'+i, label: 'L'+i })) } },
 { key: 'tags', title: 'タグ', width: 100, editable: true, editor: { type: 'select', multiple: true, search: true, options: Array.from({length: 300}, (_, i) => ({ value: 'v'+i, label: 'L'+i })) } },
 { key: 'qty', title: '数', width: 100, editable: true, filterType: 'custom', filterFn: () => true, renderFilter: (ctx) => window.mode ? el('b', 'F:' + JSON.stringify(ctx.value ?? null)) : undefined }],
 renderCalendarDay: (day) => (day.day ?? Number(day.key.slice(8))) % 2 ? el('b', 'x' + day.key.slice(8)) : undefined,
 renderOption: (ctx) => Number(String(ctx.option.value).slice(1)) % 3 === 0 ? el('b', 'C' + ctx.option.label) : Number(String(ctx.option.value).slice(1)) % 3 === 1 ? null : undefined }); 0`);
await ms(page, 400);
const optCheck = async (tag) => {
  const r = await page.evaluate(() => [...document.querySelectorAll('[role=option]')].map((e) => ({ t: e.textContent, l: e.getAttribute('aria-label'), top: Math.round(e.getBoundingClientRect().top), h: Math.round(e.getBoundingClientRect().height), id: e.id })));
  const bad = [];
  let prev = null;
  for (const o of r) { const m = /(\d+)$/.exec(o.t); if (m) { const n = +m[1]; const want = n % 3 === 0 ? 'CL' + n : 'L' + n; if (n % 3 === 1 || o.t.trim() !== want) bad.push(o); } }
  log(tag, { n: r.length, bad: bad.slice(0, 3), sample: r.slice(0, 4).map((o) => o.t) });
};
await cell(page, 1, 'cat').click(); await page.keyboard.press('F2'); await ms(page, 300);
await optCheck('select open');
for (const k of ['PageDown', 'PageDown', 'End', 'PageUp', 'Home', 'ArrowDown', 'ArrowUp']) { await page.keyboard.press(k); await ms(page, 150); await optCheck('select ' + k); }
await page.keyboard.press('Escape'); await page.keyboard.press('Escape');
await cell(page, 1, 'tags').click(); await page.keyboard.press('F2'); await ms(page, 300);
await optCheck('multi open');
await page.keyboard.type('L1'); await ms(page, 200); await optCheck('multi L1');
for (const k of ['PageDown', 'End', 'Backspace', 'Home']) { await page.keyboard.press(k); await ms(page, 150); await optCheck('multi ' + k); }
await page.keyboard.press('Escape'); await page.keyboard.press('Escape');
await cell(page, 1, 'd').click(); await page.keyboard.press('F2'); await ms(page, 300);
const cal = () => page.evaluate(() => [...document.querySelectorAll('.ssg-select-editor-popover .ssg-dp-day, .ssg-select-editor-popover button')].map((e) => e.textContent).join(' '));
log('cal', await cal());
await page.keyboard.press('PageDown'); await ms(page, 200); log('cal PageDown', await cal());
await page.keyboard.press('Control+a'); await page.keyboard.type('2/29'); await ms(page, 200); log('cal typed', await cal());
await page.keyboard.press('Escape'); await page.keyboard.press('Escape');
// renderFilter の切り替え
await cell(page, 0, 'qty').click(); await page.keyboard.press('Alt+ArrowDown'); await ms(page, 200);
await page.locator('.ssg-menu-panel .ssg-menu-item', { hasText: 'フィルター…' }).first().click(); await ms(page, 300);
const fp = () => page.evaluate(() => { const e = document.querySelector('.ssg-filter-popover'); return e && { t: e.textContent, inputs: e.querySelectorAll('input').length, act: document.activeElement.tagName + '.' + document.activeElement.className }; });
log('filter std', await fp());
await page.keyboard.type('12'); await ms(page, 100);
await page.evaluate(() => { window.mode = 1; window.grids.g.setProps({ density: 'compact' }); }); await ms(page, 200);
log('filter custom', await fp());
await page.evaluate(() => { window.mode = 0; window.grids.g.setProps({ density: 'standard' }); }); await ms(page, 200);
log('filter back', await fp());
await page.keyboard.press('Escape'); await ms(page, 200);
log('filter esc', await fp(), errs, await page.evaluate(() => window.errors.slice(0, 5)));
await close(); await done();