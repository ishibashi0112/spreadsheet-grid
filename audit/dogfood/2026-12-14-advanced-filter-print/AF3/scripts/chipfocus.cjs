// 列フィルターのチップの × をキーボードで押したときのフォーカス(1.20.0 と比べる用。plain でも動く)
const { open } = require('./lib.cjs');
const q = process.argv[2] || 'fail=0&headerFilters&rows=20000';
(async () => {
  const { browser, page } = await open(q);
  const f = () => page.evaluate(() => { const a = document.activeElement; return a ? `${a.tagName}.${String(a.className).split(' ')[0]}[${a.getAttribute('aria-label') || ''}]` : null; });
  const hf = page.locator('[data-ssg-header-filter-key="memo"] input').first();
  await hf.click();
  await page.keyboard.type('出張');
  await page.keyboard.press('Enter');
  await page.waitForTimeout(800);
  const x = page.locator('.ssg-filter-chip .ssg-filter-chip-clear').first();
  await x.focus();
  console.log('focused', await f(), await x.getAttribute('aria-label'));
  await page.keyboard.press('Enter');
  await page.waitForTimeout(600);
  console.log('after Enter on column chip x:', await f(), 'chips', await page.locator('.ssg-filter-chip').count());
  // チップバーのすべてクリア
  await hf.click();
  await page.keyboard.type('出張');
  await page.keyboard.press('Enter');
  await page.waitForTimeout(800);
  await page.locator('.ssg-filter-chip-bar-clear-all').focus();
  await page.keyboard.press('Enter');
  await page.waitForTimeout(600);
  console.log('after Enter on chip-bar clear-all:', await f());
  await browser.close();
})();
