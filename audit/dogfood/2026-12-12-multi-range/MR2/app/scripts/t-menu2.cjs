const L = require('./lib.cjs');
(async () => {
  const { browser, page } = await L.open({ path: '/', failRate: 0 });
  await L.waitForGrid(page);
  for (const item of ['Cut', 'Copy', 'Paste']) {
    await page.keyboard.press('Escape');
    await L.dragCells(page, [3, 5], [4, 5]);
    await L.dragCells(page, [7, 6], [8, 6], { mod: 'Control' });
    await page.evaluate(() => navigator.clipboard.writeText('1\t2'));
    const r0 = await L.snapshotRows(page);
    const b = await L.cellBox(page, 7, 6);
    await page.mouse.click(b.x + 10, b.y + 10, { button: 'right' });
    await page.waitForTimeout(200);
    const el = page.getByRole('menuitem', { name: new RegExp('^' + item) });
    const disabled = await el.isDisabled();
    if (!disabled) await el.click();
    await page.waitForTimeout(300);
    const notice = await page.evaluate(() => document.querySelector('.ssg-grid-notice')?.textContent ?? null);
    console.log(item, 'disabled', disabled, 'notice', notice, 'clip', JSON.stringify(await page.evaluate(() => navigator.clipboard.readText())), 'diff', L.diffRows(r0, await L.snapshotRows(page)).length);
    await page.waitForTimeout(3600);
  }
  await browser.close();
})();
