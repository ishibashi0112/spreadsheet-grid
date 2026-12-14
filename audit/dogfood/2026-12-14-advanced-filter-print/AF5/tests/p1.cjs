// 印刷: 確かめの画面・枠の中身・Ctrl+P・範囲・多すぎ・空
const L = require('./lib.cjs');
const fs = require('fs');
const out = [];
const rec = (k, v) => { out.push([k, v]); console.log(k, typeof v === 'string' ? v : JSON.stringify(v)); };
const summarize = (html) => {
  const m = (re) => (html.match(re) ?? []).length;
  const text = html.replace(/<style[\s\S]*?<\/style>/g, '').replace(/<[^>]+>/g, '\n').split('\n').map((s) => s.trim()).filter(Boolean);
  return { len: html.length, tr: m(/<tr[\s>]/g), th: m(/<th[\s>]/g), head: text.slice(0, 14).join(' | ') };
};
(async () => {
  const theme = process.argv[2] ?? 'light';
  const { browser, page, logs } = await L.open(`http://127.0.0.1:5815/?fail=0&theme=${theme}`);
  await page.waitForSelector('.ssg-root', { timeout: 20000 });
  await L.sleep(500);
  const all = await L.rows(page);
  // ── 1. 9,535 行 → 確かめの画面
  await page.click('[data-test=sample]');
  await L.sleep(300);
  const p1 = page.evaluate(() => window.__grid.print({ title: '設備の点検記録' }));
  await L.sleep(800);
  rec('1.dialog', await page.evaluate(() => { const d = document.querySelector('dialog[open], [role=dialog][aria-modal], [role=alertdialog]'); return d ? { html: d.outerHTML.slice(0, 1500), name: d.getAttribute('aria-label') ?? d.getAttribute('aria-labelledby') } : null; }));
  rec('1.dialogActive', await L.active(page));
  await page.screenshot({ path: `../shots/p1-${theme}-confirm.png` });
  // Esc
  await page.keyboard.press('Escape');
  await L.sleep(400);
  rec('1.esc', { result: await Promise.race([p1, L.sleep(1500).then(() => 'pending')]), active: await L.active(page), dialogs: await page.locator('dialog[open]').count() });
  // もう一度 → 印刷する
  const p2 = page.evaluate(() => window.__grid.print({ title: '設備の点検記録' }));
  await L.sleep(600);
  const btns = await page.evaluate(() => [...document.querySelectorAll('dialog[open] button')].map((b) => b.textContent));
  rec('1.buttons', btns);
  // 確かめている間の 2 回目の print
  rec('1.secondPrint', await page.evaluate(() => window.__grid.print()));
  await page.locator('dialog[open] button', { hasText: '印刷する' }).click();
  const r2 = await p2;
  await L.sleep(500);
  rec('1.result', r2);
  const pr = await page.evaluate(() => window.__prints.map((p) => ({ len: p.html.length, activeBefore: p.activeBefore, frameStyle: p.frameStyle })));
  rec('1.prints', pr);
  const html1 = await page.evaluate(() => window.__prints.at(-1)?.html ?? '');
  fs.writeFileSync(`../print/p1-${theme}-view.html`, html1);
  rec('1.summary', summarize(html1));
  await L.sleep(400);
  rec('1.afterprint', { iframes: await page.locator('iframe').count(), active: await L.active(page) });
  // ── 2. 少ない行(確かめなし)・行の順と値
  await page.evaluate(() => window.__grid.applyState({ filters: { advancedFilter: { join: 'and', items: [{ columnKey: 'location', filter: { kind: 'set', values: ['研究棟'] } }, { columnKey: 'result', filter: { kind: 'set', values: ['不良'] } }] } }, sort: [{ key: 'measured', direction: 'desc' }] }));
  await L.sleep(400);
  const exp = await page.evaluate(() => window.__grid.getExportData({ scope: 'view' }));
  const before = await page.evaluate(() => window.__prints.length);
  const r3 = await page.evaluate(() => window.__grid.print({ title: '研究棟の不良' }));
  await L.sleep(300);
  rec('2.result', r3);
  rec('2.exportRows', exp.rows.length);
  const html2 = await page.evaluate((b) => window.__prints[b]?.html ?? '', before);
  fs.writeFileSync(`../print/p2-${theme}-small.html`, html2);
  rec('2.summary', summarize(html2));
  // 印刷の表の本体の行を読む
  const parsed = await page.evaluate((h) => { const d = new DOMParser().parseFromString(h, 'text/html'); const tb = [...d.querySelectorAll('tbody tr')]; return tb.map((tr) => [...tr.children].map((td) => td.textContent.trim())); }, html2);
  rec('2.firstRows', parsed.slice(0, 3));
  rec('2.lastRows', parsed.slice(-2));
  const expRows = exp.rows.map((r) => r.map((c) => (c && typeof c === 'object' ? c.text ?? c.value : c)));
  rec('2.exportFirst', expRows.slice(0, 2));
  // ── 3. Ctrl+P 表の中(セル)
  const b3 = await page.evaluate(() => window.__prints.length);
  const col = await page.evaluate(() => window.__grid.getColIndex('note'));
  await page.evaluate((c) => { window.__grid.selectCell(0, c); window.__grid.focus(); }, col);
  await page.evaluate(() => { window.__lastKey = null; const f = (e) => { if (e.key === 'p') { window.removeEventListener('keydown', f); setTimeout(() => { window.__lastKey = { dp: e.defaultPrevented }; }); } }; window.addEventListener('keydown', f); });
  await page.keyboard.press('Control+p');
  await L.sleep(800);
  rec('3.ctrlP.inGrid', { prints: (await page.evaluate(() => window.__prints.length)) - b3, key: await page.evaluate(() => window.__lastKey), active: await L.active(page) });
  // 編集中の Ctrl+P
  const b4 = await page.evaluate(() => window.__prints.length);
  await page.keyboard.press('F2');
  await page.keyboard.press('Control+A');
  await page.keyboard.type('印刷前に打った値');
  await page.keyboard.press('Control+p');
  await L.sleep(1200);
  const html4 = await page.evaluate((b) => window.__prints[b]?.html ?? '', b4);
  rec('3.ctrlP.editing', { prints: (await page.evaluate(() => window.__prints.length)) - b4, hasValue: html4.includes('印刷前に打った値'), rowValue: await page.evaluate(() => window.__grid.getExportData({ scope: 'view' }).rows[0]), editorOpen: await page.locator('.ssg-root input:not([placeholder]), .ssg-root textarea').count(), active: await L.active(page) });
  // 表の外の Ctrl+P
  const b5 = await page.evaluate(() => window.__prints.length);
  await page.click('[data-test=outside]');
  await page.evaluate(() => { window.__lastKey = null; const f = (e) => { if (e.key === 'p') { window.removeEventListener('keydown', f); setTimeout(() => { window.__lastKey = { dp: e.defaultPrevented }; }); } }; window.addEventListener('keydown', f); });
  await page.keyboard.press('Control+p');
  await L.sleep(600);
  rec('3.ctrlP.outside', { prints: (await page.evaluate(() => window.__prints.length)) - b5, key: await page.evaluate(() => window.__lastKey) });
  // 組み立ての画面の中の Ctrl+P
  await page.evaluate(() => window.__grid.openAdvancedFilter());
  await L.sleep(400);
  const b6 = await page.evaluate(() => window.__prints.length);
  await page.keyboard.press('Control+p');
  await L.sleep(600);
  rec('3.ctrlP.inBuilder', { prints: (await page.evaluate(() => window.__prints.length)) - b6, active: await L.active(page) });
  await page.keyboard.press('Escape');
  // ── 4. 選んだ範囲
  await page.evaluate(() => { const g = window.__grid; g.selectRange({ start: { row: 1, col: g.getColIndex('equipNo') }, end: { row: 4, col: g.getColIndex('result') } }); });
  await L.sleep(200);
  const b7 = await page.evaluate(() => window.__prints.length);
  rec('4.selection.result', await page.evaluate(() => window.__grid.print({ scope: 'selection', orientation: 'landscape', summary: false })));
  const html7 = await page.evaluate((b) => window.__prints[b]?.html ?? '', b7);
  fs.writeFileSync(`../print/p4-${theme}-selection.html`, html7);
  rec('4.selection.summary', summarize(html7));
  // ── 5. 空
  await page.evaluate(() => window.__grid.applyState({ filters: { advancedFilter: { join: 'and', items: [{ columnKey: 'equipName', filter: { kind: 'text', value: '存在しない設備' } }] } } }));
  await L.sleep(300);
  rec('5.empty', await page.evaluate(() => window.__grid.print()));
  await L.sleep(300);
  rec('5.notice', await page.evaluate(() => [...document.querySelectorAll('[role=status], [role=alert], [class*=notice]')].map((e) => e.textContent.trim()).filter(Boolean)));
  await page.screenshot({ path: `../shots/p1-${theme}-empty.png` });
  console.log('LOGS\n' + logs.join('\n'));
  fs.writeFileSync(`../p1-${theme}.json`, JSON.stringify(out, null, 1));
  await browser.close();
})().catch((e) => { console.error('FAILED', e); process.exit(1); });
