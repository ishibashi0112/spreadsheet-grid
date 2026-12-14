// 新しい props を使わない表: 1.20.0 と候補を同じ操作で比べる
const L = require('./lib.cjs');
const fs = require('fs');
const norm = (h) => (h ?? '').replace(/<!--[^>]*-->/g, '').replace(/\s(id|aria-labelledby|aria-describedby|aria-controls)="[^"]*"/g, ' $1="X"').replace(/cl-\d+/g, 'cl-N');
(async () => {
  const [url, name] = process.argv.slice(2);
  const { browser, page, logs } = await L.open(url, { printHook: false });
  await page.waitForSelector('.ssg-root', { timeout: 20000 });
  await L.sleep(800);
  const snap = {};
  const tail = async () => page.evaluate(() => ({ filters: window.__log.filters.map((f) => JSON.stringify(f)), state: window.__log.state.length }));
  snap.a_state = await page.evaluate(() => window.__grid.getState());
  snap.a_handleKeys = await page.evaluate(() => Object.keys(window.__grid).sort());
  // 列フィルター(applyState)
  await page.evaluate(() => window.__grid.applyState({ filters: { columnFilters: { location: { kind: 'set', values: ['第1工場'] }, measured: { kind: 'number', raw: '>=50', parsed: { mode: 'comparison', operator: '>=', value: 50 } } } } }));
  await L.sleep(400);
  snap.b_view = (await L.viewKeys(page)).length;
  snap.b_state = await page.evaluate(() => window.__grid.getState().filters);
  snap.b_log = await tail();
  snap.b_chips = norm(await page.evaluate(() => document.querySelector('.ssg-filter-chip-bar')?.outerHTML));
  snap.b_top = await page.evaluate(() => document.querySelector('.ssg-root').innerText.split('\n').slice(0, 6).join(' / '));
  // 上部バーの「絞り込み」を押す → ツールパネル
  await page.locator('.ssg-bar-chip--action').first().click();
  await L.sleep(800);
  snap.c_panel = norm(await page.evaluate(() => document.querySelector('.ssg-toolpanel')?.outerHTML));
  snap.c_panelStyle = await page.evaluate(() => document.querySelector('.ssg-toolpanel')?.getAttribute('style'));
  snap.c_active = await L.active(page);
  await page.screenshot({ path: `../shots/reg-${name}-panel.png` });
  // パネルの「すべてクリア」
  await page.click('.ssg-filter-manage-clear-all');
  await L.sleep(400);
  snap.d_state = await page.evaluate(() => window.__grid.getState().filters);
  snap.d_log = await tail();
  await page.keyboard.press('Escape');
  await L.sleep(300);
  // チップバーの × と「すべてクリア」
  await page.evaluate(() => window.__grid.applyState({ filters: { columnFilters: { location: { kind: 'set', values: ['倉庫A'] }, note: { kind: 'text', value: '錆' } } } }));
  await L.sleep(300);
  await page.locator('.ssg-filter-chip-clear').first().click();
  await L.sleep(300);
  snap.e_afterX = await page.evaluate(() => window.__grid.getState().filters);
  await page.click('.ssg-filter-chip-bar-clear-all');
  await L.sleep(300);
  snap.e_afterAll = await page.evaluate(() => window.__grid.getState().filters);
  snap.e_log = await tail();
  // 列見出しのメニュー → フィルター
  const col = await page.evaluate(() => window.__grid.getColIndex('location'));
  await page.evaluate((c) => { window.__grid.selectCell(1, c); window.__grid.focus(); }, col);
  await page.keyboard.press('Alt+ArrowDown');
  await L.sleep(300);
  snap.f_menu = await page.evaluate(() => [...document.querySelectorAll('[role=menu] [role^=menuitem]')].map((e) => e.textContent.trim()));
  await page.locator('[role=menu] [role^=menuitem]', { hasText: 'フィルター…' }).click();
  await L.sleep(800);
  snap.f_popover = norm(await page.evaluate(() => document.querySelector('.ssg-popover:not(.ssg-toolpanel)')?.outerHTML.slice(0, 6000)));
  await page.keyboard.press('Escape');
  await L.sleep(300);
  // Ctrl+P(表の中と外)
  await page.evaluate((c) => { window.__grid.selectCell(1, c); window.__grid.focus(); }, col);
  await page.evaluate(() => { window.__kp = []; const f = (e) => { if (e.key === 'p') setTimeout(() => window.__kp.push(e.defaultPrevented)); }; window.addEventListener('keydown', f); document.addEventListener('keydown', f, true); });
  await page.keyboard.press('Control+p');
  await page.click('[data-test=outside]');
  await page.keyboard.press('Control+p');
  await L.sleep(300);
  snap.g_ctrlP = await page.evaluate(() => window.__kp);
  snap.g_iframes = await page.locator('iframe').count();
  // 全体の検索
  await page.locator('.ssg-root input[placeholder*="フィルター"]').first().click();
  await page.keyboard.type('冷却塔', { delay: 30 });
  await L.sleep(1000);
  snap.h_view = (await L.viewKeys(page)).length;
  snap.h_log = await tail();
  // コピー(範囲)
  await page.evaluate(() => { const g = window.__grid; g.selectRange({ start: { row: 0, col: 1 }, end: { row: 2, col: 4 } }); g.focus(); });
  snap.i_export = await page.evaluate(() => window.__grid.getExportData({ scope: 'view' }).rows.slice(0, 2));
  snap.i_csv = await page.evaluate(() => window.__grid.exportCsv ? String(window.__grid.exportCsv({ scope: 'view' })).slice(0, 400) : null);
  snap.z_logs = logs.map((l) => l.slice(0, 200));
  fs.writeFileSync(`../reg-${name}.json`, JSON.stringify(snap, null, 1));
  console.log('done', name);
  await browser.close();
})().catch((e) => { console.error('FAILED', e); process.exit(1); });
