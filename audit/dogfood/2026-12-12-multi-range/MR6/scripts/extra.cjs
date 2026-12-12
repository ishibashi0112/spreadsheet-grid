// multipage / multiexcel の確かめ(本番ビルド)
const { chromium } = require('playwright');
const BASE = process.argv[2];
(async () => {
  const browser = await chromium.launch();
  const out = {};
  const open = async (mode) => {
    const ctx = await browser.newContext({ viewport: { width: 1400, height: 900 }, reducedMotion: 'reduce' });
    await ctx.grantPermissions(['clipboard-read', 'clipboard-write'], { origin: BASE });
    const page = await ctx.newPage();
    const logs = [];
    page.on('console', (m) => logs.push(m.type() + ': ' + m.text()));
    await page.goto(`${BASE}/?mode=${mode}`);
    await page.waitForSelector('[data-pane="center"].ssg-body-row');
    await page.waitForTimeout(300);
    return { page, logs, ctx };
  };
  const cellBox = async (page, r, key) => {
    const el = page.locator(`[data-pane="center"].ssg-body-row[data-row-index="${r}"] [data-ssg-col-key="${key}"]`).first();
    const b = await el.boundingBox();
    return { x: b.x + b.width / 2, y: b.y + b.height / 2 };
  };
  const click = async (page, r, key, mod) => {
    const p = await cellBox(page, r, key);
    if (mod) await page.keyboard.down(mod);
    await page.mouse.click(p.x, p.y);
    if (mod) await page.keyboard.up(mod);
  };
  const st = (page) => page.evaluate(() => ({
    ranges: window.__grid.getSelectionRanges(),
    active: window.__grid.getActiveCell(),
    page: window.__grid.getPageInfo?.(),
    bar: document.querySelector('.ssg-bar--bottom')?.textContent,
  }));
  // multipage
  {
    const { page, logs, ctx } = await open('multipage');
    await click(page, 1, 'qty');
    await click(page, 4, 'price', 'Control');
    await click(page, 6, 'item', 'Control');
    out.page_before = await st(page);
    await page.getByRole('button', { name: 'ページ 2' }).click();
    await page.waitForTimeout(200);
    out.page_after = await st(page);
    // selectRanges で別のページの範囲を含める
    out.sel_cross = await page.evaluate(() => {
      window.__grid.selectRanges([
        { type: 'cell', range: { start: { row: 2, col: 4 }, end: { row: 2, col: 4 } } },
        { type: 'cell', range: { start: { row: 120, col: 5 }, end: { row: 121, col: 5 } } },
      ]);
      return null;
    });
    await page.waitForTimeout(300);
    out.page_selcross = await st(page);
    out.page_logs = logs.filter((l) => !l.includes('[vite]'));
    await ctx.close();
  }
  // multiexcel
  {
    const { page, logs, ctx } = await open('multiexcel');
    await click(page, 1, 'qty');
    await click(page, 3, 'discount', 'Control');
    await click(page, 5, 'qty', 'Control');
    await page.keyboard.type('9');
    await page.keyboard.press('Control+Enter');
    await page.waitForTimeout(200);
    out.excel_ctrlEnter = await page.evaluate(() => {
      const r = window.__rows();
      return { r1qty: r[1].qty, r3disc: r[3].discount, r5qty: r[5].qty, log: window.__log.filter((e) => e.t === 'rows').slice(-2) };
    });
    out.excel_ranges_after = await st(page);
    // Ctrl+D は最後の範囲だけ
    await click(page, 10, 'price');
    await page.keyboard.down('Shift'); await click(page, 12, 'price'); await page.keyboard.up('Shift');
    await click(page, 14, 'qty', 'Control');
    await page.keyboard.down('Shift'); await click(page, 16, 'qty'); await page.keyboard.up('Shift');
    out.excel_before_ctrlD = await st(page);
    const before = await page.evaluate(() => window.__rows().slice(10, 23).map((r) => [r.price, r.qty]));
    await page.keyboard.press('Control+d');
    await page.waitForTimeout(200);
    const after = await page.evaluate(() => window.__rows().slice(10, 23).map((r) => [r.price, r.qty]));
    out.excel_ctrlD = { before, after };
    out.excel_logs = logs.filter((l) => !l.includes('[vite]'));
    await ctx.close();
  }
  console.log(JSON.stringify(out, null, 1));
  await browser.close();
})();
