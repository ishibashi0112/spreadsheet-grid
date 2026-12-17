// 最小の再現。node min.cjs <port> <scenario>
const { chromium } = require('playwright');
const [port, sc] = process.argv.slice(2);
(async () => {
  const browser = await chromium.launch();
  const context = await browser.newContext({ viewport: { width: 900, height: 700 }, deviceScaleFactor: 1 });
  const page = await context.newPage();
  const msgs = [];
  page.on('console', (m) => { if (['warning', 'error'].includes(m.type())) msgs.push(`[${m.type()}] ${m.text().slice(0, 300)}`); });
  page.on('pageerror', (e) => msgs.push('pageerror ' + e.message));
  await page.goto(`http://127.0.0.1:${port}/?s=${sc}`);
  await page.locator('.ssg-body-row[data-row-key="r1"]').first().waitFor();
  await page.waitForTimeout(400);
  const cell = async (k, c) => { const b = await page.locator(`.ssg-body-row[data-row-key="${k}"] [data-ssg-col-key="${c}"]`).first().boundingBox(); return b; };
  const click = async (k, c) => { const b = await cell(k, c); await page.mouse.click(b.x + b.width / 2, b.y + b.height / 2); };
  const ch = () => page.evaluate(() => { const c = window.__g().getChanges(); return { rowCount: c.rowCount, cellCount: c.cellCount, addedCount: c.addedCount, removedCount: c.removedCount }; });
  const marks = () => page.evaluate(() => document.querySelectorAll('.ssg-unsaved-mark, .ssg-body-cell--unsaved').length);
  if (sc === 'toggle') {
    await click('r3', 'qty'); await page.keyboard.type('55'); await page.keyboard.press('Enter');
    await click('r5', 'name'); await page.keyboard.type('xyz'); await page.keyboard.press('Enter');
    await page.waitForTimeout(300);
    console.log('track', JSON.stringify(await ch()), 'marks', await marks());
    await page.evaluate(() => window.__setMode('diff')); await page.waitForTimeout(600);
    console.log('diff ', JSON.stringify(await ch()), 'diffCells', await page.evaluate(() => document.querySelectorAll('.ssg-root--diff [class*="diff"]').length));
    await page.evaluate(() => window.__setMode('track')); await page.waitForTimeout(600);
    console.log('track again', JSON.stringify(await ch()), 'marks', await marks(), 'rows r3/r5', JSON.stringify(await page.evaluate(() => window.__rows().filter((r) => ['r3', 'r5'].includes(r.id)))));
    // 比べ: diff を通さずに trackChanges の新しいオブジェクト({ rows: true })へ替えるだけ
  }
  if (sc === 'changedOnly') {
    await click('r3', 'qty'); await page.keyboard.type('55'); await page.keyboard.press('Enter');
    await page.waitForTimeout(400);
    const n = await page.evaluate(() => document.querySelectorAll('.ssg-body-row[data-row-key]').length);
    console.log('changes', JSON.stringify(await ch()), 'rendered rows', n, 'counts', JSON.stringify(await page.evaluate(() => window.__g().getRowCounts?.())));
  }
  if (sc === 'rowedit') {
    await click('r3', 'name'); await page.keyboard.press('F2'); await page.waitForTimeout(200);
    await page.keyboard.press('Control+a'); await page.keyboard.press('Delete'); await page.waitForTimeout(100);
    const hf = page.locator('[data-ssg-header-filter-key="qty"] input').first();
    await hf.waitFor({ timeout: 3000 });
    const hb = await hf.boundingBox();
    await page.mouse.click(hb.x + 10, hb.y + hb.height / 2);
    await page.waitForTimeout(300);
    const a1 = await page.evaluate(() => ({ tag: document.activeElement?.tagName, label: document.activeElement?.getAttribute('aria-label'), cls: document.activeElement?.className }));
    await page.keyboard.type('>5'); await page.keyboard.press('Enter'); await page.waitForTimeout(500);
    const r3 = await page.evaluate(() => window.__rows().find((r) => r.id === 'r3'));
    const st = await page.evaluate(() => JSON.stringify(window.__g().getState().filters));
    const hfv = await hf.inputValue().catch(() => '(none)');
    const editing = await page.evaluate(() => [...document.querySelectorAll('.ssg-cell-editor-input, .ssg-row-edit-bar, [class*="row-edit"]')].map((e) => e.className.toString().split(' ')[0] + '=' + (e.value ?? '')).slice(0, 5));
    console.log('after click hf: active', JSON.stringify(a1));
    console.log('r3', JSON.stringify(r3), 'filters', st, 'hf value', JSON.stringify(hfv), 'editing', JSON.stringify(editing));
  }
  if (sc === 'pager') {
    await page.evaluate(() => window.__setRows((rs) => rs.filter((r) => r.id !== 'r2')));
    await page.waitForTimeout(600);
    const pager = await page.evaluate(() => document.querySelector('.ssg-pager, [class*="pager"]')?.textContent);
    const bar = await page.evaluate(() => document.querySelector('.ssg-bottom-bar, [class*="bottom-bar"]')?.textContent);
    console.log('pageInfo', JSON.stringify(await page.evaluate(() => window.__g().getPageInfo())), 'counts', JSON.stringify(await page.evaluate(() => window.__g().getRowCounts?.())));
    console.log('pager', pager); console.log('bar', bar);
    console.log('rows on page 1', JSON.stringify(await page.evaluate(() => [...document.querySelectorAll('.ssg-body-row[data-row-key]')].map((e) => e.getAttribute('data-row-key') + (e.className.includes('removed') ? '(削除)' : '')).filter((v, i, a) => a.indexOf(v) === i))));
    await page.screenshot({ path: `/tmp/dogfood/P1/shots/min-pager-${port}.png` });
  }
  console.log('console:', JSON.stringify(msgs));
  await browser.close();
})();
