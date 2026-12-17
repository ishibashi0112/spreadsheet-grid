// A(経費精算)の決まった台本。usage: node scA.cjs <base> <label>
const L = require('./lib.cjs');
const base = process.argv[2];
const label = process.argv[3];
const G = 'window.__app.grid';

async function openMenu(page, title) {
  const h = page.locator(`[role="columnheader"]`).filter({ hasText: title }).first();
  const b = await h.boundingBox();
  await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2);
  await page.waitForTimeout(200);
  await page.click(`[aria-label="${title} の列メニュー"]`);
  await page.waitForTimeout(300);
}

(async () => {
  const c = await L.open({ base, gridExpr: G, label });
  const { page } = c;
  const step = async (name, fn, opts) => {
    try {
      await fn();
    } catch (e) {
      c.logs.push(`[script-error] ${name}: ${e.message.split('\n')[0]}`);
    }
    await c.snap(name, opts);
  };
  await c.snap('load', { shot: true });

  await step('click-amount-13', () => L.clickCell(page, { rowKey: 'seed-13', colKey: 'amount' }));
  await step('type-12345-enter', async () => {
    await page.keyboard.type('12345');
    await L.press(page, 'Enter');
  });
  await step('shift-range', () => L.press(page, ['Shift+ArrowDown', 'Shift+ArrowDown', 'Shift+ArrowRight']), { shot: true });
  let copied = '';
  await step('copy', async () => {
    await L.press(page, 'Control+c');
    copied = await page.evaluate(() => navigator.clipboard.readText());
    c.logs.push('[clipboard] ' + JSON.stringify(copied));
  });
  await step('paste-at-20', async () => {
    await L.clickCell(page, { rowKey: 'seed-20', colKey: 'amount' });
    await L.press(page, 'Control+v', 300);
  });
  await step('delete', () => L.press(page, 'Delete'));
  await step('undo1', () => L.press(page, 'Control+z'));
  await step('undo2', () => L.press(page, 'Control+z'));
  await step('redo1', () => L.press(page, 'Control+y'), { shot: true });
  await step('memo-edit-ctrl-enter', async () => {
    await L.clickCell(page, { rowKey: 'seed-25', colKey: 'memo' }, { dbl: true });
    await page.keyboard.type('abc');
    await L.press(page, 'Control+Enter', 300);
  });
  await step('memo-edit-enter', async () => {
    await L.clickCell(page, { rowKey: 'seed-26', colKey: 'memo' }, { dbl: true });
    await page.keyboard.type('xyz');
    await L.press(page, 'Enter', 300);
  });
  await step('memo-after-enter-escape', () => L.press(page, 'Escape', 300));
  await step('date-dblclick', async () => {
    await L.clickCell(page, { rowKey: 'seed-27', colKey: 'date' }, { dbl: true, wait: 400 });
    const info = await page.evaluate(() => {
      const ae = document.activeElement;
      return { tag: ae.tagName, type: ae.type, value: ae.value };
    });
    c.logs.push('[date-editor] ' + JSON.stringify(info));
  }, { shot: true });
  await step('date-escape', () => L.press(page, 'Escape'));
  await step('date-type-start', async () => {
    await L.clickCell(page, { rowKey: 'seed-28', colKey: 'date' });
    await page.keyboard.type('2026-11-05');
    await L.press(page, 'Enter', 300);
  });
  await step('ctrl-d-range', async () => {
    await L.clickCell(page, { rowKey: 'seed-29', colKey: 'category' });
    await L.clickCell(page, { rowKey: 'seed-32', colKey: 'category' }, { modifiers: ['Shift'] });
    await L.press(page, 'Control+d', 300);
  });
  await step('ctrl-click-add', () => L.clickCell(page, { rowKey: 'seed-35', colKey: 'amount' }, { modifiers: ['Control'] }));
  await step('checkbox-click', () => L.clickCell(page, { rowKey: 'seed-15', colKey: 'receipt' }));
  await step('checkbox-ctrl-click', () => L.clickCell(page, { rowKey: 'seed-16', colKey: 'receipt' }, { modifiers: ['Control'] }));
  await step('shift-space', () => L.press(page, 'Shift+Space'));
  await step('ctrl-space', () => L.press(page, 'Control+Space'));
  await step('escape', () => L.press(page, 'Escape'));
  await step('sort-desc', async () => {
    await openMenu(page, '金額');
    await page.locator('.ssg-menu-panel').getByText('降順で並び替え').click();
    await page.waitForTimeout(500);
  }, { shot: true });
  await step('filter-category', async () => {
    await openMenu(page, '区分');
    await page.locator('.ssg-menu-panel').getByText('フィルター…', { exact: true }).click();
    await page.waitForTimeout(500);
    const pop = page.locator('.ssg-filter-popover, .ssg-popover').first();
    await pop.getByText('（すべて選択）').click();
    await page.waitForTimeout(100);
    await pop.getByText('交通費', { exact: true }).click();
    await page.waitForTimeout(300);
  }, { shot: true });
  await step('filter-close', () => L.press(page, 'Escape', 400));
  await step('edit-in-filtered', async () => {
    const exp = await page.evaluate(() => window.__app.grid.getExportData());
    const idx = exp.rows.findIndex((r) => r.find((x) => x.columnKey === 'status')?.value === 'draft');
    c.logs.push('[first-draft-view-index] ' + idx);
    await page.evaluate((i) => window.__app.grid.selectCell(i, 2), idx);
    await page.waitForTimeout(200);
    await page.keyboard.type('7');
    await L.press(page, 'Enter', 300);
  });
  await step('undo-in-filtered', () => L.press(page, 'Control+z', 300));
  await step('clear-filter-sort', async () => {
    await page.evaluate(() => window.__app.grid.applyState({ filters: { globalText: '', columnFilters: [] }, sort: [] }));
  });
  await step('row-select', async () => {
    const box = await page.locator('[data-row-key="seed-13"] .ssg-row-checkbox').first().boundingBox();
    await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
    await page.waitForTimeout(150);
    const box2 = await page.locator('[data-row-key="seed-14"] .ssg-row-checkbox').first().boundingBox();
    await page.mouse.click(box2.x + box2.width / 2, box2.y + box2.height / 2);
  });
  await step('submit-selected', () => page.click('[data-testid="submit-btn"]'));
  await step('fill-handle', async () => {
    await L.clickCell(page, { rowKey: 'seed-30', colKey: 'amount' });
    const h = await page.locator('.ssg-fill-handle').first().boundingBox();
    if (!h) throw new Error('no fill handle');
    await page.mouse.move(h.x + h.width / 2, h.y + h.height / 2);
    await page.mouse.down();
    const cb = await (await L.cellLoc(page, { rowKey: 'seed-32', colKey: 'amount' })).boundingBox();
    await page.mouse.move(cb.x + cb.width / 2, cb.y + cb.height / 2, { steps: 8 });
    await page.waitForTimeout(150);
    await page.mouse.up();
    await page.waitForTimeout(300);
  }, { shot: true });
  await step('paste-tsv', async () => {
    await page.evaluate(() => navigator.clipboard.writeText('1000\t課税 10%\n2000\t軽減 8%\n'));
    await L.clickCell(page, { rowKey: 'seed-33', colKey: 'amount' });
    await L.press(page, 'Control+v', 300);
  });
  await step('paste-1cell-into-range', async () => {
    await page.evaluate(() => navigator.clipboard.writeText('4321'));
    await L.clickCell(page, { rowKey: 'seed-36', colKey: 'amount' });
    await L.clickCell(page, { rowKey: 'seed-38', colKey: 'amount' }, { modifiers: ['Shift'] });
    await L.press(page, 'Control+v', 300);
  });
  await step('export', async () => {
    const csv = await page.evaluate(() => window.__app.grid.exportCsv({ includeTotalRow: true, escapeFormulas: true }));
    c.logs.push('[csv] ' + JSON.stringify(csv));
    const data = await page.evaluate(() => {
      const d = window.__app.grid.getExportData();
      return { keys: Object.keys(d).sort(), headers: d.columns?.map((x) => x.key ?? x.columnKey ?? x), rows: d.rows.length };
    });
    c.logs.push('[exportData] ' + JSON.stringify(data));
    const [dl] = await Promise.all([page.waitForEvent('download'), page.click('[data-testid="csv-btn"]')]);
    const fs = require('fs');
    const p = await dl.path();
    c.logs.push('[download] ' + dl.suggestedFilename() + ' ' + JSON.stringify(fs.readFileSync(p, 'utf8')));
  });
  await step('form-add', async () => {
    await page.fill('input[name="amount"]', '5000');
    await page.fill('input[name="memo"]', 'form row');
    await page.click('[data-testid="add-btn"]');
    await page.waitForTimeout(300);
  });
  await step('undo-form-add', async () => {
    await page.click('[data-testid="undo-btn"]');
  });
  await step('tab-nav', async () => {
    await L.clickCell(page, { rowKey: 'seed-39', colKey: 'memo' });
    await L.press(page, ['Tab', 'Tab']);
  });
  await step('ctrl-end', () => L.press(page, ['Control+End']), { shot: true });
  await step('ctrl-home', () => L.press(page, ['Control+Home']));
  await step('dark', async () => {
    await page.click('[data-testid="dark-toggle"]');
    await page.waitForTimeout(300);
    await L.clickCell(page, { rowKey: 'seed-20', colKey: 'amount' });
  }, { shot: true });
  await c.done();
  console.log('done', label);
})();
