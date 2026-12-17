// H(WBS・Mantine)の決まった台本。usage: node scH.cjs <base> <label>
const L = require('./lib.cjs');
const base = process.argv[2];
const label = process.argv[3];
const G = 'window.__grid.current';
const cell = (rowKey, colKey) => ({ rowKey, colKey, root: '.ssg-root' });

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
  const main = (rowKey, colKey) => ({ rowKey, colKey });
  await c.snap('load', { shot: true });
  await step('edit-title', async () => {
    await L.clickCell(page, main('T-00001', 'title'));
    await page.keyboard.type('abc');
    await L.press(page, 'Enter', 300);
  });
  await step('due-dblclick', async () => {
    await L.clickCell(page, main('T-00118', 'due'), { dbl: true, wait: 400 });
    const info = await page.evaluate(() => { const ae = document.activeElement; return { tag: ae.tagName, type: ae.type, value: ae.value }; });
    c.logs.push('[date-editor] ' + JSON.stringify(info));
  }, { shot: true });
  await step('due-type-enter', async () => {
    await page.keyboard.press('Control+a');
    await page.keyboard.type('2026-12-24');
    await L.press(page, 'Enter', 400);
  });
  await step('ctx-outside-priority', async () => {
    await L.clickCell(page, main('T-00150', 'priority'), { button: 'right', wait: 400 });
  }, { shot: true });
  await step('ctx-complete', async () => {
    await page.locator('[role="menu"], .ssg-menu-panel').getByText('完了にする').first().click();
    await page.waitForTimeout(500);
  });
  await step('undo', () => L.press(page, 'Control+z', 400));
  await step('ctx-esc-esc', async () => {
    await L.clickCell(page, main('T-00170', 'priority'));
    await L.clickCell(page, main('T-00236', 'progress'), { modifiers: ['Shift'] });
    await L.clickCell(page, main('T-00150', 'title'), { button: 'right', wait: 400 });
    await L.press(page, 'Escape', 300);
    await L.press(page, 'Escape', 300);
  });
  await step('detail-open', async () => {
    await page.locator('[data-row-key="T-00001"] .ssg-detail-toggle').first().click();
    await page.waitForTimeout(600);
  }, { shot: true });
  await step('nested-edit', async () => {
    const sub = page.locator('[data-ssg-detail] .ssg-root, .ssg-detail-row .ssg-root').first();
    const hc = sub.locator('[data-ssg-col-key="hours"][role="gridcell"]').first();
    await hc.click();
    await page.waitForTimeout(150);
    await page.keyboard.type('3');
    await L.press(page, 'Enter', 400);
  }, { shot: true });
  await step('nested-tab-out', () => L.press(page, ['Escape', 'Tab'], 200));
  await step('detail-close', async () => {
    await page.locator('[data-ssg-detail]').getByRole('button', { name: '閉じる' }).first().click();
    await page.waitForTimeout(400);
  });
  await step('row-select-2', async () => {
    for (const k of ['T-00118', 'T-00170']) {
      const b = await page.locator(`[data-row-key="${k}"] .ssg-row-checkbox`).first().boundingBox();
      await page.mouse.click(b.x + b.width / 2, b.y + b.height / 2);
      await page.waitForTimeout(150);
    }
  });
  await step('bulk-status', async () => {
    await page.getByRole('button', { name: '状態を一括変更' }).click();
    await page.waitForTimeout(500);
  });
  await step('colmenu-priority-group', async () => {
    const h = page.locator('.ssg-root [role="columnheader"]').filter({ hasText: '優先度' }).first();
    await h.hover();
    await page.click('[aria-label="優先度 の列メニュー"]');
    await page.waitForTimeout(400);
    const items = await page.locator('.ssg-menu-panel').first().innerText();
    c.logs.push('[menu] ' + JSON.stringify(items));
    await page.locator('.ssg-menu-panel').getByText(/グループ/).first().click();
    await page.waitForTimeout(600);
  }, { shot: true });
  await step('find', async () => {
    await L.clickCell(page, main('T-00001', 'wbs'));
    await L.press(page, 'Control+f', 300);
    await page.keyboard.type('設計');
    await page.waitForTimeout(600);
    await L.press(page, 'Enter', 300);
  });
  await step('find-esc', () => L.press(page, 'Escape', 300));
  await step('add-task', async () => {
    await page.getByRole('button', { name: 'タスクを追加' }).click();
    await page.waitForTimeout(500);
    await page.keyboard.type('新タスク');
    await L.press(page, 'Enter', 400);
  }, { shot: true });
  await step('export', async () => {
    await page.getByRole('button', { name: 'CSV(小計つき)' }).click();
    await page.waitForTimeout(300);
    const csv = await page.evaluate(() => window.__lastCsv);
    c.logs.push('[csv] ' + JSON.stringify(csv.split('\r\n').slice(0, 25).join('\n')) + ' lines=' + csv.split('\r\n').length);
  });
  await step('collapse-all', async () => {
    await page.getByRole('button', { name: 'すべて閉じる', exact: true }).click();
    await page.waitForTimeout(500);
  });
  await step('reload-restore', async () => {
    await page.reload();
    await page.waitForSelector('.ssg-body-cell');
    await page.waitForTimeout(900);
    const ls = await page.evaluate(() => ({ g: localStorage.getItem('wbs-grid-grouping'), e: localStorage.getItem('wbs-grid-expanded'), badge: document.querySelector('[data-testid="grouping"]')?.textContent }));
    c.logs.push('[restore] ' + JSON.stringify(ls));
  }, { shot: true });
  await step('dark', async () => {
    await page.click('[data-testid="scheme"]');
    await page.waitForTimeout(500);
    await L.clickCell(page, main('T-00001', 'title'));
  }, { shot: true });
  await c.done();
  console.log('done', label);
})();
