// diff の間に直した値は、track へ戻したあと未保存として残るか / track→off→track とは何が違うか
const { chromium } = require('playwright');
const [port] = process.argv.slice(2);
(async () => {
  const browser = await chromium.launch();
  const page = await (await browser.newContext({ viewport: { width: 900, height: 700 } })).newPage();
  await page.goto(`http://127.0.0.1:${port}/?s=toggle`);
  await page.locator('.ssg-body-row[data-row-key="r1"]').first().waitFor();
  const click = async (k, c) => { const b = await page.locator(`.ssg-body-row[data-row-key="${k}"] [data-ssg-col-key="${c}"]`).first().boundingBox(); await page.mouse.click(b.x + b.width / 2, b.y + b.height / 2); };
  const ch = () => page.evaluate(() => window.__g().getChanges().cellCount);
  await page.evaluate(() => window.__setMode('diff')); await page.waitForTimeout(500);
  await click('r4', 'qty'); await page.keyboard.type('77'); await page.keyboard.press('Enter'); await page.waitForTimeout(300);
  console.log('edit in diff', await ch());
  await page.evaluate(() => window.__setMode('track')); await page.waitForTimeout(500);
  console.log('back to track', await ch(), JSON.stringify(await page.evaluate(() => window.__rows().find((r) => r.id === 'r4'))));
  // 元に戻すで戻すと?
  await click('r1', 'name'); await page.keyboard.press('Control+z'); await page.waitForTimeout(300);
  console.log('after undo', await ch(), JSON.stringify(await page.evaluate(() => window.__rows().find((r) => r.id === 'r4'))));
  await page.keyboard.press('Control+y'); await page.waitForTimeout(300);
  console.log('after redo', await ch(), JSON.stringify(await page.evaluate(() => window.__rows().find((r) => r.id === 'r4'))));
  await browser.close();
})();
