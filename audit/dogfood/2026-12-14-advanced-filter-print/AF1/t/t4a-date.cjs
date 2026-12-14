const { open } = require('./lib.cjs');
const { rowSel } = require('./common.cjs');
(async () => {
  for (const locale of ['en-US', 'ja-JP']) {
    const { browser, page } = await open({ context: { locale } });
    await page.click('[data-testid=open-adv]'); await page.waitForTimeout(300);
    await page.click('.ssg-advanced-filter-add >> nth=0 >> text=+ 条件');
    await page.selectOption(rowSel(0, 'select.ssg-advanced-filter-column'), 'date');
    await page.selectOption(rowSel(0, 'select.ssg-advanced-filter-operator'), 'between');
    const d = page.locator('.ssg-advanced-filter-row >> nth=0 >> input');
    await d.nth(0).click({ position: { x: 8, y: 8 } }); await page.keyboard.type(locale === 'en-US' ? '03012026' : '20260301');
    await d.nth(1).click({ position: { x: 8, y: 8 } }); await page.keyboard.type(locale === 'en-US' ? '03312026' : '20260331');
    await page.waitForTimeout(200);
    console.log(locale, await d.nth(0).inputValue(), await d.nth(1).inputValue(), await page.$eval('.ssg-advanced-filter-row', (r) => r.className), await page.$eval('.ssg-advanced-filter-state', (e) => e.textContent));
    await page.click('.ssg-advanced-filter-apply'); await page.waitForTimeout(300);
    console.log(' applied', JSON.stringify(await page.evaluate(() => window.__af1.grid().getState().filters.advancedFilter)), await page.evaluate(() => window.__af1.grid().getRowCounts().shown));
    await browser.close();
  }
})();
