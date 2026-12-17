const { chromium } = require('playwright');
const { cell, grid, findRow, filterLogs, visibleKeys } = require('./helpers.cjs');
const tapEl = async (page, loc) => { const b = await loc.boundingBox(); if (!b) throw new Error('no box'); await page.touchscreen.tap(b.x + b.width / 2, b.y + b.height / 2); return b; };
(async () => {
  const base = process.argv[2] ?? 'http://localhost:3502';
  const browser = await chromium.launch();
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, isMobile: true, hasTouch: true });
  const page = await context.newPage();
  const logs = [];
  page.on('console', (m) => logs.push(`[${m.type()}] ${m.text()}`));
  page.on('pageerror', (e) => logs.push(`[pageerror] ${e.message}`));
  await page.goto(base + '/', { waitUntil: 'networkidle' });
  await page.locator('.ssg-body-row').first().waitFor();
  await page.waitForTimeout(800);
  console.log('coarse', await page.evaluate(() => [matchMedia('(pointer: coarse)').matches, matchMedia('(hover: none)').matches, innerWidth, document.documentElement.scrollWidth]));
  await page.screenshot({ path: 'shots/09-mobile.png' });
  // toggle tap: T0003 (Feature 1.1.1, closed)
  const tg = page.locator('.ssg-body-row[data-row-key="T0003"] .ssg-tree-toggle').first();
  const tb = await tg.boundingBox();
  console.log('toggle box', tb);
  await tapEl(page, tg);
  await page.waitForTimeout(400);
  console.log('after tap toggle visible', (await visibleKeys(page)).slice(0, 8));
  // tap a cell -> active, double tap -> edit name
  const nameCell = cell(page, 'T0004', 'name');
  await tapEl(page, nameCell);
  await page.waitForTimeout(400);
  console.log('active', await grid(page, (g) => { const a = g.getActiveCell(); return a && [a.row, a.col, g.getRowKey(a.row)]; }));
  await tapEl(page, nameCell); await page.waitForTimeout(80); await tapEl(page, nameCell);
  await page.waitForTimeout(400);
  const ed = await page.evaluate(() => { const a = document.activeElement; return [a.tagName, a.className, a.getAttribute('inputmode'), a.value]; });
  console.log('editor', ed);
  await page.keyboard.press('End'); await page.keyboard.type(' (m)'); await page.keyboard.press('Enter');
  await page.waitForTimeout(300);
  console.log('name after', (await findRow(page, 'T0004')).name);
  await page.screenshot({ path: 'shots/09-mobile-edit.png' });
  // swipe horizontally on body via CDP touch
  const cdp = await context.newCDPSession(page);
  const body = await page.locator('.ssg-body-row[data-pane="center"]').nth(3).boundingBox();
  const sx = 340, sy = body.y + 10;
  const before = await page.evaluate(() => { const s = document.querySelector('.ssg-root [data-ssg-scroller], .ssg-scroller'); return s ? [s.scrollLeft, s.scrollTop] : null; });
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: sx, y: sy }] });
  for (let i = 1; i <= 10; i++) { await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: sx - i * 20, y: sy - i * 25 }] }); await page.waitForTimeout(16); }
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await page.waitForTimeout(800);
  const scrollers = await page.evaluate(() => Array.from(document.querySelectorAll('.ssg-root *')).filter((e) => e.scrollLeft > 0 || e.scrollTop > 0).map((e) => [e.className.slice(0, 40), e.scrollLeft, e.scrollTop]));
  console.log('scrolled', before, scrollers);
  console.log('active after swipe', await grid(page, (g) => { const a = g.getActiveCell(); return a && [a.row, a.col]; }), 'sel', await grid(page, (g) => g.getSelectionRanges?.()));
  await page.screenshot({ path: 'shots/09-mobile-swipe.png' });
  // date: double tap start of T0005 => native input expected
  await grid(page, (g) => g.revealRow('T0005', { columnKey: 'start' }));
  await page.waitForTimeout(300);
  const st = cell(page, 'T0005', 'start');
  await tapEl(page, st); await page.waitForTimeout(80); await tapEl(page, st);
  await page.waitForTimeout(400);
  console.log('date editor', await page.evaluate(() => { const a = document.activeElement; return [a.tagName, a.type, a.value, !!document.querySelector('.ssg-date-editor-popover')]; }));
  await page.keyboard.press('Escape');
  // owner: double tap, type, list item height
  await grid(page, (g) => g.revealRow('T0003', { columnKey: 'owner' }));
  await page.waitForTimeout(300);
  const ow = cell(page, 'T0003', 'owner');
  await tapEl(page, ow); await page.waitForTimeout(80); await tapEl(page, ow);
  await page.waitForTimeout(300);
  await page.keyboard.type('Kim');
  await page.locator('[role="option"]').first().waitFor();
  await page.waitForTimeout(400);
  const opt = page.locator('[role="option"]').nth(1);
  console.log('option h', (await opt.boundingBox()).height, await opt.innerText());
  await page.screenshot({ path: 'shots/09-mobile-owner.png' });
  await tapEl(page, opt);
  await page.waitForTimeout(400);
  console.log('owner after', (await findRow(page, 'T0003')).ownerName, (await findRow(page, 'T0024')).ownerName);
  // header filter on mobile: tap input in name header filter
  const hf = page.locator('[data-ssg-header-filter-key="name"] input').first();
  await grid(page, (g) => g.revealRow('T0001', { columnKey: 'name' }));
  await page.waitForTimeout(200);
  await tapEl(page, hf);
  await page.keyboard.type('cache');
  await page.waitForTimeout(700);
  console.log('hf font', await hf.evaluate((e) => getComputedStyle(e).fontSize), 'page', await grid(page, (g) => g.getPageInfo()), await grid(page, (g) => g.getRowCounts()));
  await page.screenshot({ path: 'shots/09-mobile-filter.png' });
  // pager
  const pager = await page.evaluate(() => { const p = document.querySelector('.ssg-pager, [class*="pager"]'); if (!p) return null; const r = p.getBoundingClientRect(); return [p.className, r.left, r.right, r.width, p.innerText.replace(/\n/g, ' | ')]; });
  console.log('pager', pager);
  console.log(filterLogs(logs).join('\n'));
  await browser.close();
})();
