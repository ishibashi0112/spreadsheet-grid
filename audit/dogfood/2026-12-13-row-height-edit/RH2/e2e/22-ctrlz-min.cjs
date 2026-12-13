const { open, clearLog, gridLog } = require('./lib.cjs');
async function state(page) {
  return page.evaluate(() => {
    const ae = document.activeElement;
    return { ae: ae ? ae.tagName.toLowerCase() + '.' + String(ae.className).split(' ')[0] + (ae.getAttribute('data-ssg-row-edit-button') ? '[' + ae.getAttribute('data-ssg-row-edit-button') + ']' : '') : null, editing: window.__rh2.editing(), strip: !!document.querySelector('.ssg-row-edit-strip'), r2: window.__rh2.rows().find((r) => r.id === 2).hours, r5: window.__rh2.rows().find((r) => r.id === 5).hours };
  });
}
(async () => {
  for (const mac of [false, true]) {
    const mod = mac ? 'Meta' : 'Control';
    const { browser, page, consoleMsgs } = await open('/', { mac });
    const cell = (k, c) => page.locator(`.ssg-body-row[data-row-key="${k}"] [data-ssg-col-key="${c}"]`).first();
    // history empty: edit row 2, draft hours 3
    await cell(2, 'hours').dblclick();
    await page.keyboard.press(`${mod}+a`);
    await page.keyboard.type('3');
    console.log(mac ? 'MAC' : 'WIN', 'A0 draft', JSON.stringify(await state(page)));
    // click read-only id cell of the editing row
    await cell(2, 'id').click();
    await page.waitForTimeout(150);
    console.log('A1 click id cell of editing row', JSON.stringify(await state(page)));
    await page.keyboard.press(`${mod}+z`);
    await page.waitForTimeout(150);
    console.log('A2 Ctrl/Cmd+Z (history empty)', JSON.stringify(await state(page)), await gridLog(page));
    // Tab to strip Save
    await page.keyboard.press('Escape');
    await page.waitForTimeout(150);
    // make history non-empty: save edit on row 5
    await cell(5, 'hours').dblclick();
    await page.keyboard.press(`${mod}+a`);
    await page.keyboard.type('4');
    await page.keyboard.press('Enter');
    await page.waitForTimeout(200);
    await clearLog(page);
    await cell(2, 'hours').dblclick();
    await page.keyboard.press(`${mod}+a`);
    await page.keyboard.type('3');
    await cell(2, 'id').click();
    await page.waitForTimeout(150);
    console.log('B1 history non-empty, focus after id click', JSON.stringify(await state(page)));
    await page.keyboard.press(`${mod}+z`);
    await page.waitForTimeout(150);
    console.log('B2 Ctrl/Cmd+Z', JSON.stringify(await state(page)), await gridLog(page));
    // focus Save button
    await cell(2, 'hours').dblclick();
    await page.keyboard.press(`${mod}+a`);
    await page.keyboard.type('3');
    await page.keyboard.press('Tab'); await page.keyboard.press('Tab'); await page.keyboard.press('Tab');
    await clearLog(page);
    console.log('B2b on Save button', JSON.stringify(await state(page)));
    await page.locator('[data-ssg-row-edit-button=save]').focus();
    await page.keyboard.press(`${mod}+z`);
    await page.waitForTimeout(150);
    console.log('B3 Ctrl/Cmd+Z on Save button', JSON.stringify(await state(page)), await gridLog(page));
    await page.evaluate(() => window.__rh2.grid().undo());
    await page.waitForTimeout(150);
    console.log('B4 handle.undo()', JSON.stringify(await state(page)), await gridLog(page));
    console.log('CONSOLE', consoleMsgs.join('\n'));
    await browser.close();
  }
})();
