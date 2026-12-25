import { start, done, log, cell, ms } from './h.mjs';
const COLS = `[{ key: 'name', title: '名前', width: 160, editable: true }, { key: 'qty', title: '数量', width: 100, editable: true, filterType: 'number' }, { key: 'cat', title: '分類', width: 100, editable: true }]`;
const gated = (re) => { const waiting = []; let open = false; return { before: (p) => p.route(re, (r) => { if (open) return r.continue(); waiting.push(r); }), release: async () => { open = true; for (const r of waiting) await r.continue(); } }; };
const active = (page) => page.evaluate(() => { const e = document.activeElement; return `${e.tagName}.${e.className}`; });
// A. imeDirectInput が後から届く: フォーカス・編集・ドラッグ中
{
  const g = gated(/features\/imeDirectInput\./);
  const { page, errs, close } = await start({ lazy: true, ...g });
  await page.evaluate(`window.mount('g', { rows: makeRows(30), rowKeyGetter: r => r.id, columns: ${COLS}, imeDirectInput: true }, { lazy: true }); 0`);
  await ms(page, 300);
  await cell(page, 2, 'name').click();
  const a0 = await active(page);
  await g.release(); await ms(page, 500);
  const a1 = await active(page);
  // CDP の IME
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Input.imeSetComposition', { text: 'か', selectionStart: 1, selectionEnd: 1 });
  await cdp.send('Input.insertText', { text: '漢' });
  await ms(page, 200);
  const ed = await page.locator('#g .ssg-cell-editor-input').count() ? await page.locator('#g .ssg-cell-editor-input').first().inputValue() : null;
  log('A ime focus', { a0, a1, ed, errs });
  await close();
}
// B. 編集中(文字)に imeDirectInput / fillHandle / contextMenu が届く
{
  const g = gated(/features\/(imeDirectInput|fillHandle|contextMenu|find|richCopy|scrollHint)\./);
  const { page, errs, close } = await start({ lazy: true, ...g });
  await page.evaluate(`window.mount('g', { rows: makeRows(30), rowKeyGetter: r => r.id, columns: ${COLS}, imeDirectInput: true, fillHandle: true, enableContextMenu: true, find: true, copyFormat: 'rich', getContextMenuItems: () => [{ key: 'a', label: 'A', onSelect() {} }] }, { lazy: true }); 0`);
  await ms(page, 300);
  await cell(page, 2, 'name').dblclick();
  await page.keyboard.type('abc');
  const a0 = await active(page);
  await g.release(); await ms(page, 500);
  const a1 = await active(page);
  await page.keyboard.type('def');
  await page.keyboard.press('Enter'); await ms(page, 200);
  log('B editing', { a0, a1, val: await page.evaluate(() => window.grids.g.rowsNow[2].name), a2: await active(page), errs });
  await page.keyboard.type('zz'); await ms(page, 100);
  log('B next edit', { a3: await active(page) });
  await close();
}
// C. 範囲のドラッグの途中に届く
{
  const g = gated(/features\/(imeDirectInput|fillHandle|contextMenu|find|richCopy|scrollHint|standardContextMenu)\./);
  const { page, errs, close } = await start({ lazy: true, ...g });
  await page.evaluate(`window.mount('g', { rows: makeRows(30), rowKeyGetter: r => r.id, columns: ${COLS}, imeDirectInput: true, fillHandle: true, enableContextMenu: 'standard', find: true }, { lazy: true }); 0`);
  await ms(page, 300);
  const b1 = await cell(page, 2, 'name').boundingBox(); const b2 = await cell(page, 5, 'qty').boundingBox(); const b3 = await cell(page, 8, 'cat').boundingBox();
  await page.mouse.move(b1.x + 20, b1.y + 5); await page.mouse.down(); await page.mouse.move(b2.x + 20, b2.y + 5, { steps: 4 });
  await g.release(); await ms(page, 500);
  await page.mouse.move(b3.x + 20, b3.y + 5, { steps: 4 }); await page.mouse.up(); await ms(page, 100);
  log('C drag', { sel: await page.evaluate(() => window.grids.g.h.getSelectionRanges?.()), a: await active(page), handle: await page.locator('#g .ssg-fill-handle').count(), errs });
  await cell(page, 4, 'name').click({ button: 'right' }); await ms(page, 200);
  log('C menu', { menu: await page.locator('.ssg-menu-panel').count() });
  await close();
}
// D. 編集中に「最初の描画に効く」機能を足す(validateRow / pagination / treeData / trackChanges / dataSource)
for (const [name, props] of [['rowEdit', `{ validateRow: () => null }`], ['pagination', `{ pagination: { pageSize: 10 } }`], ['changeTracking', `{ trackChanges: true }`], ['cellSpan', `{ columns: ${COLS}.map((c, i) => i === 2 ? { ...c, spanRows: true } : c) }`], ['grouping', `{ columns: ${COLS}.map((c, i) => i === 2 ? { ...c, rowGroup: true } : c) }`], ['newRow', `{ newRow: { createRow: () => ({ id: 999, name: '' }) } }`], ['rowHeights', `{ getRowHeight: () => 50 }`]]) {
  const g = gated(new RegExp(`features/${name}\\.`));
  const { page, errs, close } = await start({ lazy: true, ...g });
  await page.evaluate(`window.mount('g', { rows: makeRows(30), rowKeyGetter: r => r.id, columns: ${COLS} }, { lazy: true }); 0`);
  await ms(page, 300);
  await cell(page, 2, 'name').dblclick();
  await page.keyboard.press('Control+a'); await page.keyboard.type('abc');
  await page.evaluate(`window.grids.g.setProps(${props}); 0`); await ms(page, 100);
  const mid = { a: await active(page), loading: await page.locator('#g .ssg-root--loading').count() };
  await page.keyboard.type('d');
  await g.release(); await ms(page, 500);
  const post = await active(page);
  await page.keyboard.type('e'); await page.keyboard.press('Enter'); await ms(page, 200);
  log('D ' + name, { mid, post, val: await page.evaluate(() => window.grids.g.rowsNow[2].name), undo: await page.evaluate(() => window.grids.g.h.canUndo?.()), errs, werr: await page.evaluate(() => window.errors.slice(0, 3)) });
  await close();
}
await done();