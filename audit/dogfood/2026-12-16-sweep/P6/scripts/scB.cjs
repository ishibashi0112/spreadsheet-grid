// B(株価ボード・英語)の決まった台本。usage: node scB.cjs <base> <label>
const L = require('./lib.cjs');
const fs = require('fs');
const base = process.argv[2];
const label = process.argv[3];
const G = 'window.__app.grid()';
const cell = (rowKey, colKey) => ({ rowKey, colKey });

(async () => {
  const c = await L.open({ base, gridExpr: G, label });
  const { page } = c;
  const cjk = async (where) => {
    const found = await page.evaluate(() => {
      const out = new Set();
      const walk = (n) => {
        for (const t of n.querySelectorAll('*')) {
          for (const a of ['aria-label', 'title', 'placeholder', 'data-ssg-tooltip', 'aria-description', 'aria-roledescription']) {
            const v = t.getAttribute(a);
            if (v && /[\u3000-\u30ff\u4e00-\u9fff\uff00-\uffef]/.test(v)) out.add(`@${a}=${v}`);
          }
        }
        const w = document.createTreeWalker(n, NodeFilter.SHOW_TEXT);
        let x;
        while ((x = w.nextNode())) if (/[\u3000-\u30ff\u4e00-\u9fff\uff00-\uffef]/.test(x.nodeValue)) out.add(x.nodeValue.trim().slice(0, 80));
      };
      walk(document.body);
      return [...out];
    });
    if (found.length) c.logs.push(`[cjk ${where}] ` + JSON.stringify(found));
  };
  const step = async (name, fn, opts) => {
    try {
      await fn();
    } catch (e) {
      c.logs.push(`[script-error] ${name}: ${e.message.split('\n')[0]}`);
    }
    await c.snap(name, opts);
    if (opts?.cjk) await cjk(name);
  };
  await c.snap('load', { shot: true });
  await cjk('load');

  await step('click-target-MV', () => L.clickCell(page, cell('MV', 'target')));
  await step('target-invalid-mark', async () => {
    await page.keyboard.type('999');
    await L.press(page, 'Enter', 400);
    await L.press(page, 'ArrowUp', 400);
  }, { shot: true, cjk: true });
  await step('memo-reject', async () => {
    await L.clickCell(page, cell('LWR', 'memo'));
    await page.keyboard.type('x'.repeat(70));
    await L.press(page, 'Enter', 400);
  }, { shot: true, cjk: true });
  await step('memo-reject-escape', () => L.press(page, 'Escape', 300));
  await step('memo-valid', async () => {
    await L.clickCell(page, cell('ABO', 'memo'));
    await page.keyboard.type('hello');
    await L.press(page, 'Enter', 300);
  });
  await step('range', async () => {
    await L.clickCell(page, cell('MV', 'last'));
    await L.clickCell(page, cell('HCS', 'volume'), { modifiers: ['Shift'] });
  }, { cjk: true });
  await step('ctx-inside', async () => {
    await L.clickCell(page, cell('DZOX', 'change'), { button: 'right', wait: 400 });
  }, { shot: true, cjk: true });
  await step('ctx-inside-esc', () => L.press(page, 'Escape', 300));
  await step('ctx-inside-esc2', () => L.press(page, 'Escape', 300));
  await step('ctx-outside', async () => {
    await L.clickCell(page, cell('KRK', 'memo'), { button: 'right', wait: 400 });
  }, { shot: true });
  await step('ctx-set-target', async () => {
    await page.locator('[role="menu"]').getByText('Set target to last price').click();
    await page.waitForTimeout(400);
    const hl = await page.evaluate(() => [...document.querySelectorAll('[class*="flash"],[class*="changed"],[data-ssg-changed]')].map((e) => e.className).slice(0, 5));
    c.logs.push('[highlight] ' + JSON.stringify(hl));
  });
  await step('undo-after-menu', () => L.press(page, 'Control+z', 400));
  await step('find', async () => {
    await L.clickCell(page, cell('LWR', 'symbol'));
    await L.press(page, 'Control+f', 300);
    await page.keyboard.type('Apex');
    await page.waitForTimeout(500);
    await L.press(page, 'Enter', 300);
  }, { shot: true, cjk: true });
  await step('find-esc', () => L.press(page, 'Escape', 300));
  await step('colmenu-sector', async () => {
    const h = page.locator('[role="columnheader"]').filter({ hasText: 'Sector' }).first();
    await h.hover();
    await page.click('[aria-label="Column menu for Sector"]');
    await page.waitForTimeout(400);
  }, { shot: true, cjk: true });
  await step('filter-sector', async () => {
    await page.locator('.ssg-menu-panel').getByText(/^Filter/).first().click();
    await page.waitForTimeout(500);
    const pop = page.locator('.ssg-filter-popover, .ssg-popover').first();
    await pop.getByText(/Select all/).first().click();
    await page.waitForTimeout(100);
    await pop.getByText('Technology', { exact: true }).click();
    await page.waitForTimeout(400);
  }, { shot: true, cjk: true });
  await step('filter-close', () => L.press(page, 'Escape', 400), { cjk: true });
  await step('top-gainers', () => page.getByRole('button', { name: 'Top gainers' }).click(), { wait: 600 });
  await step('clear-sort', () => page.getByRole('button', { name: 'Clear sort' }).click(), { wait: 600 });
  await step('clear-filter', () => page.evaluate(() => window.__app.grid().applyState({ filters: { globalText: '', columnFilters: [] } })), { wait: 400 });
  await step('copy-range', async () => {
    await L.clickCell(page, cell('LWR', 'symbol'));
    await L.clickCell(page, cell('YCYL', 'changePct'), { modifiers: ['Shift'] });
    await L.press(page, 'Control+c', 200);
    c.logs.push('[clipboard] ' + JSON.stringify(await page.evaluate(() => navigator.clipboard.readText())));
  });
  await step('cut-target', async () => {
    await L.clickCell(page, cell('HCS', 'target'));
    await L.press(page, 'Control+x', 200);
    c.logs.push('[clipboard] ' + JSON.stringify(await page.evaluate(() => navigator.clipboard.readText())));
  }, { shot: true });
  await step('paste-after-cut', async () => {
    await L.clickCell(page, cell('IDIB', 'target'));
    await L.press(page, 'Control+v', 400);
  });
  await step('ctrl-d-memo', async () => {
    await L.clickCell(page, cell('ABO', 'memo'));
    await L.press(page, ['Shift+ArrowDown', 'Shift+ArrowDown', 'Shift+ArrowDown']);
    await L.press(page, 'Control+d', 400);
  });
  await step('ctrl-semicolon', async () => {
    await L.clickCell(page, cell('BS', 'memo'));
    await L.press(page, 'Control+;', 400);
  });
  await step('ctrl-semicolon-enter', () => L.press(page, 'Enter', 300));
  await step('export', async () => {
    const [dl] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Export CSV' }).click()]);
    const p = await dl.path();
    const t = fs.readFileSync(p, 'utf8');
    c.logs.push('[download] ' + dl.suggestedFilename() + ' len=' + t.length + ' head=' + JSON.stringify(t.slice(0, 600)) + ' tail=' + JSON.stringify(t.slice(-400)));
    const d = await page.evaluate(() => { const d = window.__app.grid().getExportData({ includeTotalRow: true }); return { keys: Object.keys(d).sort(), rows: d.rows.length, cols: d.columns.length }; });
    c.logs.push('[exportData] ' + JSON.stringify(d));
  });
  await step('feed-apply', async () => {
    await page.evaluate(() => { window.__app.setMode('apply'); });
    await page.waitForTimeout(100);
    await page.evaluate(() => { window.__app.setRunning(true); });
    await page.waitForTimeout(1100);
    await page.evaluate(() => { window.__app.setRunning(false); });
    await page.waitForTimeout(200);
    const info = await page.evaluate(() => ({ ticks: window.__app.ticks(), flash: document.querySelectorAll('[class*="flash"]').length, up: document.querySelectorAll('[class*="--up"],[class*="-up"]').length }));
    c.logs.push('[feed] ' + JSON.stringify(info));
  }, { shot: true });
  await step('undo-feed', async () => {
    await L.clickCell(page, cell('LWR', 'symbol'));
    await L.press(page, 'Control+z', 400);
  });
  await step('dblclick-target-edit-esc', async () => {
    await L.clickCell(page, cell('KRK', 'target'), { dbl: true, wait: 300 });
    await page.keyboard.type('5');
    await L.press(page, 'Escape', 300);
  });
  await c.done();
  console.log('done', label);
})();
