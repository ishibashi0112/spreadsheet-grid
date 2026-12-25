import { open, api, sleep } from './lib.mjs';
for (const nos of ['', '&nostrict']) for (const mode of ['state', 'copy', 'shell', 'late', 'latecopy', 'noshare', 'query']) { await api('/api/reset', { n: 1000, m: 30 });
  const { browser, page, errs } = await open('/items?manual&mode=' + mode + nos); await page.waitForSelector('[data-row-key="I3"]'); await sleep(200);
  await page.click(`[data-row-key="I3"] [data-ssg-col-key="name"]`); await page.keyboard.type('aaa'); await page.keyboard.press('Enter'); await sleep(150);
  const a = await page.evaluate(() => [grid.getChanges().cellCount, grid.canUndo(), grid.getRow('I3').name]);
  await page.evaluate(() => { grid.setCellValues([{ rowKey: 'I7', columnKey: 'name', value: 'x' }]); }); await sleep(100);
  const b = await page.evaluate(() => [grid.getChanges().cellCount, grid.canUndo(), grid.getRow('I7').name]);
  // 貼り付け相当: Delete
  await page.click(`[data-row-key="I9"] [data-ssg-col-key="name"]`); await page.keyboard.press('Delete'); await sleep(100);
  console.log(nos, mode, 'エディタ', a, 'setCellValues', b, 'Delete', await page.evaluate(() => [grid.getChanges().cellCount, grid.canUndo(), grid.getRow('I9').name]), errs); await browser.close(); }