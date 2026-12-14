const fs = require('fs');
const { open, counts, logs, clearLog, active } = require('./lib.cjs');
const hook = require('./printhook.cjs');
const keyHook = () => { window.__keys = []; window.addEventListener('keydown', (e) => { if (e.key === 'p' || e.key === 'P') window.__keys.push({ prevented: e.defaultPrevented, target: String(e.target.className || e.target.tagName).slice(0, 60) }); }); };
(async () => {
  const { browser, page, consoleMsgs } = await open({ init: `(${hook.toString()})(); (${keyHook.toString()})();` });
  const g = (fn, arg) => page.evaluate(fn, arg);
  const nPrints = () => g(() => window.__prints.length);
  const endPrint = () => g(() => window.__lastPrintWin && window.__lastPrintWin.dispatchEvent(new Event('afterprint')));
  // --- 5,000 行を超える: 確かめの画面
  g(() => window.__af1.grid().print({ title: '全件' }).then((r) => (window.__res = r)));
  await page.waitForTimeout(800);
  const confirmInfo = await g(() => { const d = document.querySelector('dialog[open]'); return d ? { tag: d.tagName, cls: d.className, label: d.getAttribute('aria-label') || d.getAttribute('aria-labelledby'), text: d.innerText, parent: d.parentElement.className.slice(0, 40) } : null; });
  console.log('confirm', JSON.stringify(confirmInfo), 'active', await active(page));
  await page.screenshot({ path: '../shots/t10-confirm.png' });
  await page.keyboard.press('Escape'); await page.waitForTimeout(400);
  console.log('after Esc result', JSON.stringify(await g(() => window.__res)), 'active', await active(page), 'prints', await nPrints());
  g(() => window.__af1.grid().print({ title: '全件' }).then((r) => (window.__res2 = r)));
  await page.waitForTimeout(600);
  console.log('2nd confirm active', await active(page));
  await page.keyboard.press('Enter'); await page.waitForTimeout(4000);
  console.log('after Enter result', JSON.stringify(await g(() => window.__res2)), 'prints', await nPrints());
  await endPrint(); await page.waitForTimeout(300);
  // --- 選んだ範囲
  await g(() => window.__af1.grid().applyState({ filters: { columnFilters: { status: { kind: 'select', value: '出荷済' } } } }));
  await page.waitForTimeout(400);
  await page.click('.ssg-body-cell[data-ssg-col-key=region] >> nth=0');
  await page.keyboard.down('Shift');
  await page.click('.ssg-body-cell[data-ssg-col-key=confirmed] >> nth=4');
  await page.keyboard.up('Shift');
  await page.waitForTimeout(200);
  console.log('selection', JSON.stringify(await g(() => window.__af1.grid().getSelection())));
  const before = await nPrints();
  await page.click('[data-testid=print-menu]'); await page.waitForTimeout(200);
  await page.click('[data-testid=print-selection]'); await page.waitForTimeout(1500);
  console.log('selection print', await page.textContent('[data-testid=print-message]'));
  const selHtml = await g((i) => window.__prints[i] && window.__prints[i].html, before);
  if (selHtml) fs.writeFileSync('../shots/print-selection.html', selHtml);
  await endPrint(); await page.waitForTimeout(300);
  // --- 横向き
  await g(() => window.__af1.grid().applyState({ filters: { columnFilters: { status: { kind: 'select', value: '出荷済' } }, advancedFilter: { join: 'and', items: [{ columnKey: 'region', filter: { kind: 'set', values: ['四国'] } }] } } }));
  await page.waitForTimeout(400);
  const before2 = await nPrints();
  await page.click('[data-testid=print-menu]'); await page.waitForTimeout(200);
  await page.click('[data-testid=print-landscape]'); await page.waitForTimeout(1500);
  console.log('landscape print', await page.textContent('[data-testid=print-message]'));
  const lHtml = await g((i) => window.__prints[i] && window.__prints[i].html, before2);
  if (lHtml) fs.writeFileSync('../shots/print-landscape.html', lHtml);
  await endPrint(); await page.waitForTimeout(300);
  // --- Ctrl+P: 表のセル
  await page.click('.ssg-body-cell[data-ssg-col-key=branch] >> nth=1');
  let b = await nPrints();
  await page.keyboard.press('Control+p'); await page.waitForTimeout(1200);
  console.log('Ctrl+P in cell → prints +', (await nPrints()) - b, 'keys', JSON.stringify(await g(() => window.__keys.slice(-1))));
  await endPrint(); await page.waitForTimeout(400);
  console.log('focus after afterprint', await active(page));
  // --- Ctrl+P: 編集中
  await page.click('.ssg-body-cell[data-ssg-col-key=product] >> nth=0');
  await page.keyboard.press('Enter'); await page.waitForTimeout(200);
  await page.keyboard.press('Control+a');
  await page.keyboard.type('打ちかけの名前', { delay: 10 });
  b = await nPrints();
  await page.keyboard.press('Control+p'); await page.waitForTimeout(1500);
  const editHtml = await g((i) => window.__prints[i] && window.__prints[i].html, b);
  console.log('Ctrl+P while editing → prints +', (await nPrints()) - b, 'contains typed?', editHtml ? editHtml.includes('打ちかけの名前') : null, 'row0 product', await g(() => window.__af1.rows().find((r) => r.id === window.__af1.grid().getRowKey(0))?.product), 'keys', JSON.stringify(await g(() => window.__keys.slice(-1))));
  await endPrint(); await page.waitForTimeout(400);
  console.log('focus after afterprint (editing case)', await active(page));
  // --- Ctrl+P: 見出しのフィルター欄
  await page.click('[data-ssg-header-filter-key=product] input');
  b = await nPrints();
  await page.keyboard.press('Control+p'); await page.waitForTimeout(1200);
  console.log('Ctrl+P in header filter → prints +', (await nPrints()) - b, JSON.stringify(await g(() => window.__keys.slice(-1))));
  await endPrint(); await page.waitForTimeout(300);
  // --- Ctrl+P: グローバル検索欄
  await page.click('.ssg-root input[placeholder*=グローバル]');
  b = await nPrints();
  await page.keyboard.press('Control+p'); await page.waitForTimeout(1200);
  console.log('Ctrl+P in global filter → prints +', (await nPrints()) - b, JSON.stringify(await g(() => window.__keys.slice(-1))));
  await endPrint(); await page.waitForTimeout(300);
  // --- Ctrl+P: Mantine の入力欄(グリッドの外)
  await page.click('[data-testid=outside-input]');
  b = await nPrints();
  await page.keyboard.press('Control+p'); await page.waitForTimeout(800);
  console.log('Ctrl+P in Mantine input → prints +', (await nPrints()) - b, JSON.stringify(await g(() => window.__keys.slice(-1))));
  // --- Ctrl+P: 組み立ての画面の中
  await page.click('[data-testid=open-adv]'); await page.waitForTimeout(400);
  b = await nPrints();
  await page.keyboard.press('Control+p'); await page.waitForTimeout(1200);
  console.log('Ctrl+P in builder → prints +', (await nPrints()) - b, JSON.stringify(await g(() => window.__keys.slice(-1))), await active(page));
  await endPrint(); await page.waitForTimeout(300);
  await page.keyboard.press('Escape');
  // --- Ctrl+Shift+P
  await page.click('.ssg-body-cell[data-ssg-col-key=branch] >> nth=1');
  b = await nPrints();
  await page.keyboard.press('Control+Shift+p'); await page.waitForTimeout(800);
  console.log('Ctrl+Shift+P in cell → prints +', (await nPrints()) - b, JSON.stringify(await g(() => window.__keys.slice(-1))));
  console.log(consoleMsgs.join('\n'));
  await browser.close();
})();
