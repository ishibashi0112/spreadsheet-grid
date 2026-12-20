// 行のキーの無い表(キー = 位置)
const { open } = require('./lib.cjs');
const ids = (h) => h(() => window.rowsChangeLog?.at(-1)?.keys.slice(0, 10) ?? null);
(async () => {
  const { browser, page, exec, h, show, clean } = await open('/unkeyed');
  show('caps', await h(() => window.grid.getCapabilities()));
  show('getCellNotes', await h(() => window.grid.getCellNotes()));
  show('set_notes', await exec('unkeyed_set_notes', { notes: [{ rowKey: 0, column: 'note', text: 'x' }] }));
  show('read_rows', await exec('unkeyed_read_rows', { start: 0, count: 3, columns: ['id', 'product'] }));
  // ハンドル: 待たずに 2 回(位置を渡す)
  show('handle insert after 3 + after 5 (sync)', await h(() => {
    const a = window.grid.insertRows({ after: 3 });
    const b = window.grid.insertRows({ after: 5 });
    return { a, b };
  }));
  await page.waitForTimeout(200);
  show('ids after', await ids(h));
  show('handle insert end x2 (sync)', await h(() => {
    const a = window.grid.insertRows({ count: 1 });
    const b = window.grid.insertRows({ count: 1 });
    return { a, b };
  }));
  await page.waitForTimeout(200);
  show('len', await h(() => window.rowsChangeLog.map((e) => e.length)));
  show('handle delete x2 (sync)', await h(() => {
    const a = window.grid.deleteRows([0]);
    const b = window.grid.deleteRows([0]);
    return { a: { deleted: a.deleted, ids: a.rows.map((r) => r.id), reason: a.reason }, b: { deleted: b.deleted, ids: b.rows.map((r) => r.id), reason: b.reason } };
  }));
  await page.waitForTimeout(200);
  show('ids after delete', await ids(h));
  // dryRun の後の本番(dryRun は前の変更を見ない?)
  show('handle delete then dryRun (sync)', await h(() => {
    const a = window.grid.deleteRows([0]);
    const b = window.grid.deleteRows([0], { dryRun: true });
    const c = window.grid.insertRows({ after: 1, dryRun: true });
    return { a: { deleted: a.deleted, ids: a.rows.map((r) => r.id) }, b: { deleted: b.deleted, ids: b.rows.map((r) => r.id), reason: b.reason }, c };
  }));
  await page.waitForTimeout(200);
  show('ids', await ids(h));
  // 道具を待たずに続けて(AI が 1 つの返事で 2 つ呼ぶ)
  const r = await h(async () => {
    const ex = window.agentTools.execute;
    const p1 = ex('unkeyed_delete_rows', { rowKeys: [0] });
    const p2 = ex('unkeyed_delete_rows', { rowKeys: [1] });
    const p3 = ex('unkeyed_add_rows', { rows: [{ cells: [{ column: 'note', value: 'after 2' }] }], before: null, after: 2 });
    return Promise.all([p1, p2, p3]);
  });
  show('tools in parallel', r.map((o) => ({ ok: o.ok, error: o.error, deleted: o.deleted, rows: o.rows?.map((x) => x.cells[0]), added: o.added, rowKeys: o.rowKeys })));
  show('ids after tools', await ids(h));
  show('tool descriptions mention position?', await h(() => window.agentTools.definitions.filter((d) => /delete_rows|add_rows|read_rows/.test(d.name)).map((d) => `${d.name}: ${/position/i.test(d.description) ? 'mentions position' : 'no position'}`)));
  const gv = await exec('unkeyed_get_view', {});
  show('get_view (keys?)', { activeCell: gv.activeCell, features: gv.features, note: Object.keys(gv) });
  show('console', clean().join('\n'));
  await browser.close();
})();