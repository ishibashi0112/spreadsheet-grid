const { open, counts, logs, clearLog, active, viewIds } = require('./lib.cjs');
const { cmp } = require('./common.cjs');
(async () => {
  const { browser, page, consoleMsgs } = await open();
  const g = (fn, arg) => page.evaluate(fn, arg);
  for (const mode of ['adv', 'col']) {
    if (mode === 'adv') await g(() => window.__af1.grid().applyState({ filters: { columnFilters: {}, advancedFilter: { join: 'or', items: [{ columnKey: 'region', filter: { kind: 'set', values: ['四国'] } }, { columnKey: 'qty', filter: { kind: 'numberSet', condition: { mode: 'comparison', operator: '>=', value: 39 }, set: null } }] } } }));
    else await g(() => window.__af1.grid().applyState({ filters: { advancedFilter: null, columnFilters: { region: { kind: 'select', value: '四国' } } } }));
    await page.waitForTimeout(400);
    const n0 = (await counts(page)).shown;
    const firstId = await g(() => window.__af1.grid().getRowKey(0));
    // 1 行目の地域を 九州 に変える(select エディタ)
    console.log('setCellValues', JSON.stringify(await g((id) => window.__af1.grid().setCellValues([{ rowKey: id, columnKey: 'region', value: '九州' }]), firstId)));
    await page.waitForTimeout(500);
    const row = await g((id) => window.__af1.rows().find((r) => r.id === id), firstId);
    const n1 = (await counts(page)).shown;
    console.log(`${mode}: before ${n0}, edited ${firstId} region=${row.region} qty=${row.qty}, after ${n1}, still shown? ${(await viewIds(page)).includes(firstId)}, active`, JSON.stringify(await g(() => window.__af1.grid().getActiveCell())));
    await g(() => window.__af1.grid().undo && window.__af1.grid().undo()); await page.waitForTimeout(400);
  }
  // 並べ替え + 印刷の順
  console.log(consoleMsgs.join('\n'));
  await browser.close();
})();
