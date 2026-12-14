const fs = require('fs');
const { open, active } = require('./lib.cjs');
const hook = require('./printhook.cjs');
(async () => {
  const { browser, page, consoleMsgs } = await open({ init: `(${hook.toString()})();` });
  const g = (fn, arg) => page.evaluate(fn, arg);
  const endPrint = () => g(() => window.__lastPrintWin && window.__lastPrintWin.dispatchEvent(new Event('afterprint')));
  // ダーク
  await page.click('[data-testid=dark]'); await page.waitForTimeout(500);
  await page.click('[data-testid=open-adv]'); await page.waitForTimeout(400);
  await page.selectOption('.ssg-advanced-filter-top select', 'or');
  await page.click('.ssg-advanced-filter-add >> nth=0 >> text=+ 条件');
  await page.selectOption('.ssg-advanced-filter-row >> nth=0 >> select.ssg-advanced-filter-column', 'region');
  await page.click('.ssg-advanced-filter-row >> nth=0 >> .ssg-advanced-filter-choice >> text=四国');
  await page.click('.ssg-advanced-filter-add >> nth=0 >> text=+ 条件');
  await page.selectOption('.ssg-advanced-filter-row >> nth=1 >> select.ssg-advanced-filter-column', 'amount');
  await page.screenshot({ path: '../shots/t12-dark-builder.png' });
  await page.click('.ssg-advanced-filter-row >> nth=1 >> input'); await page.keyboard.type('7000000');
  await page.click('.ssg-advanced-filter-apply'); await page.waitForTimeout(400);
  await page.keyboard.press('Escape'); await page.waitForTimeout(200);
  await page.screenshot({ path: '../shots/t12-dark.png' });
  const r = await g(() => window.__af1.grid().print({ title: 'ダークから印刷' }));
  console.log('dark print', JSON.stringify(r));
  fs.writeFileSync('../shots/print-dark.html', await g(() => window.__prints[window.__prints.length - 1].html));
  await endPrint();
  await page.click('[data-testid=dark]'); await page.waitForTimeout(300);
  // モーダル
  await page.click('[data-testid=open-modal]'); await page.waitForTimeout(600);
  await page.click('[data-testid=modal-adv]'); await page.waitForTimeout(500);
  const where = await g(() => { const p = document.querySelector('.ssg-advanced-filter'); return p ? { inModal: !!p.closest('.mantine-Modal-root, .mantine-Modal-inner'), parent: p.closest('[role=dialog]')?.className.slice(0, 60) } : null; });
  console.log('builder in modal', JSON.stringify(where), 'active', await active(page));
  await page.click('.ssg-advanced-filter-add >> nth=0 >> text=+ 条件');
  await page.selectOption('.ssg-advanced-filter-row >> nth=0 >> select.ssg-advanced-filter-column', 'region');
  await page.click('.ssg-advanced-filter-row >> nth=0 >> .ssg-advanced-filter-choice >> text=関東');
  await page.click('.ssg-advanced-filter-row >> nth=0 >> .ssg-advanced-filter-choice >> text=近畿');
  await page.screenshot({ path: '../shots/t12-modal-builder.png' });
  await page.click('.ssg-advanced-filter-apply'); await page.waitForTimeout(400);
  console.log('modal grid counts', JSON.stringify(await g(() => window.__af1.modalGrid().getRowCounts())));
  await page.keyboard.press('Escape'); await page.waitForTimeout(400);
  console.log('after Esc: modal open?', await page.isVisible('.mantine-Modal-content'), 'builder?', (await page.$('.ssg-advanced-filter')) !== null, 'active', await active(page));
  // 列メニューの「フィルター…」
  // 印刷ボタン
  await page.click('[data-testid=modal-print]'); await page.waitForTimeout(1200);
  console.log('modal print msg', await page.textContent('[data-testid=modal-msg]'), 'prints', await g(() => window.__prints.length));
  fs.writeFileSync('../shots/print-modal.html', await g(() => window.__prints[window.__prints.length - 1].html));
  const iframeParent = await g(() => { const f = document.querySelector('iframe.ssg-print-frame'); return f ? f.parentElement.className.slice(0, 60) : null; });
  console.log('iframe parent', iframeParent);
  await endPrint(); await page.waitForTimeout(300);
  console.log('after afterprint active', await active(page), 'modal open?', await page.isVisible('.mantine-Modal-content'));
  // Ctrl+P in modal grid cell
  await page.click('.mantine-Modal-content .ssg-body-cell[data-ssg-col-key=rep] >> nth=0');
  const b = await g(() => window.__prints.length);
  await page.keyboard.press('Control+p'); await page.waitForTimeout(1000);
  console.log('Ctrl+P in modal grid → prints +', (await g(() => window.__prints.length)) - b, 'title', await g(() => window.__prints[window.__prints.length - 1].html.match(/<title>([^<]*)/)?.[1]));
  await endPrint(); await page.waitForTimeout(300);
  // チップの × in modal
  console.log('modal chipbar', await g(() => document.querySelector('.mantine-Modal-content .ssg-filter-chip-bar, .mantine-Modal-content [class*=chip-bar]')?.innerText));
  // Esc の連打でモーダルが閉じるか: 列メニューを開いて Esc
  await page.click('.mantine-Modal-content .ssg-body-cell[data-ssg-col-key=rep] >> nth=0');
  await page.keyboard.press('Escape'); await page.waitForTimeout(300);
  console.log('Esc on cell: modal open?', await page.isVisible('.mantine-Modal-content'));
  console.log(consoleMsgs.join('\n'));
  await browser.close();
})();
