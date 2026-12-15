const { chromium } = require('playwright');
const { printInit } = require('./printlib');
(async () => {
  const kill = setTimeout(() => { console.log('TIMEOUT'); process.exit(2); }, 200000);
  const browser = await chromium.launch();
  for (const f of ['none', 'std', 'af-no-toolpanel', 'af-no-filtering', 'std-af', 'std-print']) {
    const ctx = await browser.newContext({ viewport: { width: 1200, height: 800 } });
    await ctx.addInitScript(printInit);
    const page = await ctx.newPage();
    const logs = [];
    page.on('console', (m) => { if (m.type() === 'warning' || m.type() === 'error') logs.push(`[${m.type()}] ${m.text()}`); });
    page.on('pageerror', (e) => logs.push(`[pageerror] ${e.message}`));
    await page.goto('http://localhost:3812/bare?f=' + f, { waitUntil: 'networkidle' });
    await page.waitForSelector('.ssg-body-row');
    await page.waitForTimeout(500);
    const atLoad = logs.length;
    // filter grid to few rows to avoid confirm: 300 rows fine
    await page.getByRole('button', { name: 'print()' }).click();
    await page.waitForTimeout(1500);
    const out1 = await page.getByTestId('out').textContent();
    await page.getByRole('button', { name: 'print()' }).click();
    await page.waitForTimeout(800);
    const afterPrint = logs.length;
    await page.getByRole('button', { name: 'openAdvancedFilter()' }).click();
    await page.waitForTimeout(1200);
    const builder = await page.locator('.ssg-advanced-filter').count();
    const panel = await page.locator('.ssg-toolpanel').count();
    const afterOpen = logs.length;
    await page.keyboard.press('Escape');
    // Ctrl+P in cell
    await page.locator('.ssg-body-row [data-ssg-col-key="company"]').first().click();
    await page.evaluate(() => { window.__kd = []; window.addEventListener('keydown', (e) => { if (e.key === 'p') setTimeout(() => window.__kd.push(e.defaultPrevented), 0); }, true); });
    await page.keyboard.press('Control+p');
    await page.waitForTimeout(800);
    const kd = await page.evaluate(() => window.__kd);
    console.log(`\n=== ${f}: print() -> ${out1}; builder ${builder}, panel ${panel}; Ctrl+P prevented ${JSON.stringify(kd)}; printCalls ${await page.evaluate(() => window.__printCalls.length)}`);
    console.log('  chips/top:', await page.evaluate(() => { const t = document.querySelector('.ssg-bar--top'); return t && t.innerText.replace(/\s+/g, ' ').slice(0, 120); }));
    logs.forEach((l, i) => console.log(`  ${i < atLoad ? 'load' : i < afterPrint ? 'print' : i < afterOpen ? 'open' : 'ctrlP'} ${l.replace(/\n/g, ' ⏎ ').slice(0, 600)}`));
    await ctx.close();
  }
  await browser.close();
  clearTimeout(kill);
})();
