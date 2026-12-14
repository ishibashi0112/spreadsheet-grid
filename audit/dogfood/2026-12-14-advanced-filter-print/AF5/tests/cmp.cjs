// React 版と Solid 版を同じ操作で比べる
const L = require('./lib.cjs');
const fs = require('fs');
const norm = (h) => (h ?? '').replace(/<!--[^>]*-->/g, '').replace(/\s(id|aria-labelledby|aria-describedby|aria-controls|for)="[^"]*"/g, ' $1="X"').replace(/ data-mantine-stop-propagation="true"/g, '').replace(/印刷 2026-\d\d-\d\d \d\d:\d\d/g, '印刷 T');
(async () => {
  const [url, name] = process.argv.slice(2);
  const { browser, page, logs } = await L.open(url);
  await page.waitForSelector('.ssg-root', { timeout: 20000 });
  await L.sleep(600);
  const snap = {};
  const sec = async () => norm(await page.evaluate(() => document.querySelector('.ssg-advanced-filter')?.outerHTML ?? null));
  await page.evaluate(() => window.__grid.openAdvancedFilter());
  await L.sleep(500);
  snap.a_open = await sec(); snap.a_active = await L.active(page);
  await page.keyboard.press('Enter');
  await L.sleep(200);
  snap.b_afterAddActive = await L.active(page);
  const rows = page.locator('[data-ssg-advanced-filter-row]');
  await rows.nth(0).locator('.ssg-advanced-filter-column').selectOption('location');
  await rows.nth(0).locator('.ssg-advanced-filter-choice', { hasText: '第1工場' }).click();
  snap.c_afterChoice = await sec(); snap.c_active = await L.active(page);
  await page.click('.ssg-advanced-filter > .ssg-advanced-filter-add >> text=+ まとまり');
  await L.sleep(200);
  snap.d_group = await sec(); snap.d_active = await L.active(page);
  await rows.nth(1).locator('.ssg-advanced-filter-column').selectOption('measured');
  await rows.nth(1).locator('.ssg-advanced-filter-operator').selectOption('lessThan');
  await rows.nth(1).locator('.ssg-advanced-filter-input').click();
  await page.keyboard.type('1O'); // 読めない値(O)
  snap.e_invalid = await sec();
  await page.keyboard.press('Backspace');
  await page.keyboard.type('0');
  await page.keyboard.press('Enter');
  await L.sleep(300);
  snap.f_enterInValue = { filters: await L.af(page), state: await L.draftState(page), active: await L.active(page) };
  await page.click('.ssg-advanced-filter-apply');
  await L.sleep(400);
  snap.g_applied = { filters: await L.af(page), active: await L.active(page), counts: await L.logCounts(page), view: (await L.viewKeys(page)).length };
  snap.g_sec = await sec();
  snap.g_chips = norm(await page.evaluate(() => document.querySelector('.ssg-filter-chip-bar')?.outerHTML));
  snap.g_topbar = await page.evaluate(() => document.querySelector('.ssg-root').innerText.split('\n').slice(0, 6).join(' / '));
  // 開いたままコードで変える
  await rows.nth(0).locator('.ssg-advanced-filter-choice', { hasText: '倉庫A' }).click();
  await page.evaluate(() => window.__grid.applyState({ filters: { advancedFilter: { join: 'and', items: [{ columnKey: 'note', filter: { kind: 'text', value: '錆' } }] } } }));
  await L.sleep(400);
  snap.h_codeChange = { active: await L.active(page), state: await L.draftState(page) };
  snap.h_sec = await sec();
  // openAdvancedFilter 2 回目
  await page.evaluate(() => window.__grid.openAdvancedFilter());
  await L.sleep(300);
  snap.i_reopenActive = await L.active(page);
  // 組み立ての画面の中の Ctrl+P
  await page.keyboard.press('Control+p');
  await L.sleep(500);
  snap.j_ctrlPInBuilder = await page.evaluate(() => window.__prints.length);
  await page.keyboard.press('Escape');
  await L.sleep(300);
  snap.k_afterEsc = await L.active(page);
  // 印刷
  await page.evaluate(() => window.__grid.applyState({ filters: { advancedFilter: { join: 'or', items: [{ columnKey: 'location', filter: { kind: 'set', values: ['第1工場'] } }, { columnKey: 'result', filter: { kind: 'set', values: ['不良'] }, not: true }] } } }));
  await L.sleep(300);
  snap.l_printResult = await page.evaluate(() => window.__grid.print({ title: '比較' }));
  await L.sleep(400);
  snap.l_printHtml = norm(await page.evaluate(() => window.__prints.at(-1)?.html));
  snap.m_afterPrintActive = await L.active(page);
  snap.n_logs = logs.filter((l) => !/EFFECT_|^\s+(in|at)\s/.test(l)).map((l) => l.slice(0, 200));
  snap.n_solidDiag = logs.filter((l) => /^\[warning\] \[EFFECT_/.test(l)).map((l) => l.slice(0, 120));
  fs.writeFileSync(`../cmp-${name}.json`, JSON.stringify(snap, null, 1));
  await page.screenshot({ path: `../shots/cmp-${name}.png` });
  console.log('done', name, snap.l_printResult, snap.g_applied.view);
  await browser.close();
})().catch((e) => { console.error('FAILED', e); process.exit(1); });
