// TanStack Query のキャッシュを rows にする: 編集・元に戻す・未保存
import { open, api, sleep } from './lib.mjs';
for (const mode of ['state', 'noshare', 'query']) { await api('/api/reset', { n: 1000, m: 30 });
  const { browser, page, errs } = await open('/items?manual&mode=' + mode); await page.waitForSelector('[data-row-key="I3"]');
  const g = () => page.evaluate(() => { const c = grid.getChanges(); return { ch: c.rows.map((r) => r.rowKey + ':' + r.columnKeys + '=' + r.columnKeys.map((k) => r.row[k])).join(' '), add: c.addedCount, rem: c.removedCount, undo: grid.canUndo(), redo: grid.canRedo(), r3: grid.getRow('I3')?.name, r4: grid.getRow('I4')?.name, act: JSON.stringify(grid.getActiveCell()), n: grid.getRowCounts().total }; });
  const edit = async (id, k, v) => { await page.click(`[data-row-key="${id}"] [data-ssg-col-key="${k}"]`); await page.keyboard.type(v); await page.keyboard.press('Enter'); await sleep(80); };
  console.log('---', mode); await edit('I3', 'name', 'aaa'); console.log('edit1', await g()); await edit('I4', 'name', 'bbb'); console.log('edit2', await g());
  await page.keyboard.press('Control+z'); await sleep(100); console.log('undo1', await g()); await page.keyboard.press('Control+z'); await sleep(100); console.log('undo2', await g()); await page.keyboard.press('Control+y'); await sleep(100); console.log('redo', await g());
  await page.evaluate(() => { grid.deleteRows(['I5']); }); await sleep(100); console.log('del', await g()); await page.keyboard.press('Control+z'); await sleep(100); console.log('undo del', await g());
  await page.evaluate(() => { grid.insertRows({ values: [{ name: '新' }] }); }); await sleep(100); console.log('ins', await g()); await page.evaluate(() => grid.undo()); await sleep(100); console.log('undo ins', await g());
  console.log(await page.evaluate(() => grid.setCellValues([{ rowKey: 'I7', columnKey: 'name', value: 'x' }])), await page.evaluate(() => grid.setCellValues([{ rowKey: 'I8', columnKey: 'name', value: 'y' }]))); await sleep(100); console.log('set', await g());
  console.log(errs); await browser.close(); }