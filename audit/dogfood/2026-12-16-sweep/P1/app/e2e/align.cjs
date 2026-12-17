// 外から rows が減ったときの合わせ直し(ページ・アクティブセル・選択・編集)
const { chromium } = require('playwright');
const [port, extraQ = ''] = process.argv.slice(2);
(async () => {
  const browser = await chromium.launch();
  const page = await (await browser.newContext({ viewport: { width: 900, height: 700 } })).newPage();
  const msgs = [];
  page.on('console', (m) => { if (['warning', 'error'].includes(m.type())) msgs.push(`[${m.type()}] ${m.text().slice(0, 200)}`); });
  page.on('pageerror', (e) => msgs.push('pageerror ' + e.message));
  await page.goto(`http://127.0.0.1:${port}/?s=align&m=1${extraQ}`);
  await page.locator('.ssg-body-row[data-row-key="r1"]').first().waitFor();
  const click = async (k, c, mods = []) => { const b = await page.locator(`.ssg-body-row[data-row-key="${k}"] [data-ssg-col-key="${c}"]`).first().boundingBox(); for (const m of mods) await page.keyboard.down(m); await page.mouse.click(b.x + b.width / 2, b.y + b.height / 2); for (const m of mods) await page.keyboard.up(m); };
  const st = () => page.evaluate(() => { const g = window.__g(); const s = g.getState(); return { page: g.getPageInfo(), active: s.activeCell ?? null, ranges: g.getSelectionRanges?.(), rows: window.__rows().length, editors: [...document.querySelectorAll('.ssg-cell-editor-input')].map((e) => e.getAttribute('aria-label') + '=' + e.value), bodyKeys: [...new Set([...document.querySelectorAll('.ssg-body-row[data-row-key]')].map((e) => e.getAttribute('data-row-key')))] }; });
  // 1) 3 ページ目(r11, r12)で r12 を選び、Ctrl で r11 も足す → rows を 8 行に
  await page.evaluate(() => window.__g().setPage(2)); await page.waitForTimeout(300);
  await click('r12', 'qty'); await click('r11', 'name', ['Control']);
  console.log('before', JSON.stringify(await st()));
  await page.evaluate(() => window.__setRows((rs) => rs.slice(0, 8))); await page.waitForTimeout(400);
  console.log('after shrink', JSON.stringify(await st()));
  await page.keyboard.press('Delete'); await page.waitForTimeout(300);
  console.log('after Delete', JSON.stringify(await st()), JSON.stringify(await page.evaluate(() => window.__rows().slice(5))));
  // 2) 編集中(打ちかけ)の行を外から消す
  await click('r7', 'name'); await page.keyboard.press('F2'); await page.keyboard.type('abc'); await page.waitForTimeout(200);
  console.log('editing', JSON.stringify(await st()));
  await page.evaluate(() => window.__setRows((rs) => rs.filter((r) => r.id !== 'r7'))); await page.waitForTimeout(400);
  console.log('after remove editing row', JSON.stringify(await st()));
  await page.keyboard.type('Z'); await page.keyboard.press('Enter'); await page.waitForTimeout(300);
  console.log('after typing Z+Enter', JSON.stringify(await st()), JSON.stringify(await page.evaluate(() => window.__rows().map((r) => r.id + ':' + r.name))));
  // 3) 全部消して、戻す
  await page.evaluate(() => window.__setRows([])); await page.waitForTimeout(300);
  console.log('empty', JSON.stringify(await st()));
  await page.keyboard.press('ArrowDown'); await page.keyboard.press('Delete'); await page.waitForTimeout(200);
  await page.evaluate(() => window.__setRows(Array.from({ length: 12 }, (_, i) => ({ id: 'n' + i, name: 'N' + i, qty: i })))); await page.waitForTimeout(400);
  console.log('refill', JSON.stringify(await st()));
  console.log('console:', JSON.stringify(msgs));
  await browser.close();
})();
