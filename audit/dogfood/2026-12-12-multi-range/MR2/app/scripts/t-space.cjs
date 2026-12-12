const L = require('./lib.cjs');
(async () => {
  const { browser, page } = await L.open({ path: '/', failRate: 0 });
  await L.waitForGrid(page);
  const setup = async () => { await page.keyboard.press('Escape'); await L.clickCell(page, 3, 5); await L.clickCell(page, 7, 6, { mod: 'Control' }); };
  await setup(); await page.keyboard.press('Shift+Space'); console.log('Shift+Space', JSON.stringify(await L.ranges(page)));
  await setup(); await page.keyboard.press('Control+Space'); console.log('Ctrl+Space', JSON.stringify(await L.ranges(page)));
  await setup(); await page.keyboard.press('Control+d'); console.log('Ctrl+D ranges', JSON.stringify(await L.ranges(page)));
  await setup(); await page.keyboard.press('PageDown'); console.log('PageDown', JSON.stringify(await L.ranges(page)));
  await setup(); await page.keyboard.press('Control+ArrowDown'); console.log('Ctrl+Down', JSON.stringify(await L.ranges(page)));
  await setup(); await page.keyboard.press('Control+Shift+ArrowDown'); console.log('Ctrl+Shift+Down', JSON.stringify(await L.ranges(page)).slice(0, 300));
  await setup(); await page.keyboard.press('F2'); await page.keyboard.press('Escape'); console.log('F2+Esc', JSON.stringify(await L.ranges(page)));
  await browser.close();
})();
