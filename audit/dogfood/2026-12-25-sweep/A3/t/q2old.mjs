import { open, api, sleep } from './lib.mjs';
for (const nos of ['']) for (const mode of ['state', 'copy', 'shell', 'late', 'latecopy', 'noshare', 'query']) { await api('/api/reset', { n: 1000, m: 30 });
  const { browser, page, errs } = await open('/items?manual&mode=' + mode + nos); await page.waitForSelector('[data-row-key="I3"]'); await sleep(200);
  await page.click(`[data-row-key="I3"] [data-ssg-col-key="name"]`); await page.keyboard.type('aaa'); await page.keyboard.press('Enter'); await sleep(150);
  const a = await page.evaluate(() => [grid.getChanges().cellCount, grid.canUndo()]);
  await page.click('[data-row-key="I7"] [data-ssg-col-key="name"]'); await page.keyboard.press('Delete'); await sleep(100);
  const b = await page.evaluate(() => [grid.getChanges().cellCount, grid.canUndo()]);
  // 貼り付け相当: Delete
  await page.click(`[data-row-key="I9"] [data-ssg-col-key="name"]`); await page.keyboard.press('Delete'); await sleep(100);
  console.log(nos, mode, 'エディタ', a, 'setCellValues', b, 'Delete', await page.evaluate(() => [grid.getChanges().cellCount, grid.canUndo()]), errs); await browser.close(); }