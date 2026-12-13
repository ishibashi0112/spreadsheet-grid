const { open, cellBox } = require('./lib.cjs');
(async () => {
  for (const mac of [false, true]) {
    const { browser, page } = await open('/', { mac });
    await page.waitForTimeout(400);
    let b = await cellBox(page, 5, 'member');
    await page.mouse.click(b.x, b.y);
    await page.waitForTimeout(100);
    const b2 = await cellBox(page, 5, 'status');
    await page.keyboard.down('Shift');
    await page.mouse.click(b2.x, b2.y);
    await page.keyboard.up('Shift');
    await page.waitForTimeout(150);
    const bar = await page.evaluate(() => document.querySelector('.ssg-bar--bottom').textContent);
    await page.keyboard.press(mac ? 'Meta+c' : 'Control+c');
    await page.waitForTimeout(150);
    console.log('mac', mac, 'bar', bar, 'clip', JSON.stringify(await page.evaluate(() => navigator.clipboard.readText())));
    // modifiers option form
    await page.mouse.click(b.x, b.y);
    await page.mouse.click(b2.x, b2.y, { modifiers: ['Shift'] });
    await page.waitForTimeout(150);
    console.log('  with modifiers option, bar', await page.evaluate(() => document.querySelector('.ssg-bar--bottom').textContent));
    await browser.close();
  }
})();
