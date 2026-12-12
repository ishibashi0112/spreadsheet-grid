const L = require('./lib.cjs');
const step = async (page, label) => {
  const r = await L.ranges(page);
  const bar = await page.locator('.ssg-bar--bottom').textContent();
  const sel = await L.selectedCells(page);
  const ov = await L.overlays(page);
  console.log(`\n## ${label}\nranges=${JSON.stringify(r)}\nbar=${bar}\naria-selected(${sel.length})=${sel.slice(0, 30).join(' ')}\noverlays=${JSON.stringify(ov)}`);
};
(async () => {
  const { browser, page, logs } = await L.open({});
  await L.waitForGrid(page);
  // 1) セル → Ctrl+セル
  await L.clickCell(page, 3, 5); // row1 onHand
  await L.clickCell(page, 6, 6, { mod: 'Control' }); // row4 reserved
  await step(page, 'cell + ctrl cell');
  // 2) Ctrl+ドラッグ
  await L.dragCells(page, [8, 3], [10, 4], { mod: 'Control' });
  await step(page, 'ctrl drag');
  await page.screenshot({ path: '/tmp/dogfood-mr/MR2/shots/add-3.png' });
  // 3) Ctrl+行番号
  {
    const b = await page.locator('[role="row"][aria-rowindex="13"] [role="rowheader"]').first().boundingBox();
    await page.keyboard.down('Control');
    await page.mouse.click(b.x + b.width / 2, b.y + b.height / 2);
    await page.keyboard.up('Control');
  }
  await step(page, 'ctrl row header');
  // 4) Ctrl+列見出し
  {
    const b = await page.locator('[role="columnheader"][aria-colindex="8"]').first().boundingBox();
    await page.keyboard.down('Control');
    await page.mouse.click(b.x + 20, b.y + b.height / 2);
    await page.keyboard.up('Control');
  }
  await step(page, 'ctrl col header');
  await page.screenshot({ path: '/tmp/dogfood-mr/MR2/shots/add-5.png' });
  // 5) Shift+クリックで最後の範囲を広げる
  await page.keyboard.down('Shift');
  await L.clickCell(page, 4, 9);
  await page.keyboard.up('Shift');
  await step(page, 'shift click after col (extends last)');
  // 6) 選んだ所の上で Ctrl+クリック
  await L.clickCell(page, 6, 6, { mod: 'Control' });
  await step(page, 'ctrl click inside selected');
  // 7) Esc
  await page.keyboard.press('Escape');
  await step(page, 'esc');
  console.log('\nlogs:\n' + logs.join('\n'));
  await browser.close();
})();
