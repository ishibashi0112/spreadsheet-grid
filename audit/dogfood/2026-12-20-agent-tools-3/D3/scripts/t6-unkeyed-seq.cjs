// 行のキーの無い表: 1 回読んだキーで続けて消す/書く、親が遅れて行を入れる(?delay)
const { open } = require('./lib.cjs');
(async () => {
  {
    const { browser, exec, h, show } = await open('/unkeyed');
    const read = await exec('unkeyed_read_rows', { start: 0, count: 10, columns: ['id', 'product'] });
    show('read (key -> id)', read.rows.map((r) => `${r.key}->${r.cells[0]}`).join(' '));
    const d1 = await exec('unkeyed_delete_rows', { rowKeys: [3] });
    show('delete key 3 (meant id 4)', { deleted: d1.rows.map((r) => r.cells[0]), keys: d1.rows.map((r) => r.key) });
    const d2 = await exec('unkeyed_delete_rows', { rowKeys: [7] });
    show('delete key 7 (meant id 8)', { deleted: d2.rows.map((r) => r.cells[0]), full: JSON.stringify(d2).slice(0, 400) });
    const s = await exec('unkeyed_set_cells', { edits: [{ rowKey: 8, column: 'note', value: 'id 9 のつもり' }] });
    show('set_cells key 8 (meant id 9)', s);
    show('which row got it', await h(() => window.rowsChangeLog.length && document.querySelector('[data-testid=counts]').textContent));
    const after = await exec('unkeyed_read_rows', { start: 0, count: 10, columns: ['id', 'note'] });
    show('after', after.rows.map((r) => `${r.key}->${r.cells.join('/')}`).join(' '));
    await browser.close();
  }
  {
    const { browser, page, exec, h, show } = await open('/unkeyed?delay=600');
    const p = h(async () => {
      const ex = window.agentTools.execute;
      return Promise.all([ex('unkeyed_add_rows', { rows: [{ cells: [{ column: 'note', value: 'A' }] }], before: null, after: 1 }), ex('unkeyed_delete_rows', { rowKeys: [5] }), ex('unkeyed_add_rows', { rows: [{ cells: [{ column: 'note', value: 'B' }] }], before: 2, after: null })]);
    });
    show('[delay] add after 1 + delete 5 + add before 2', await p);
    await page.waitForTimeout(1500);
    show('[delay] rowsChangeLog', await h(() => window.rowsChangeLog.map((e) => e.keys.slice(0, 8))));
    // ハンドル: 描かれる前の 2 回目
    show('[delay] handle sync insert end + delete', await h(() => ({ a: window.grid.insertRows({}), b: window.grid.deleteRows([0]) })));
    await page.waitForTimeout(1000);
    await browser.close();
  }
  {
    const { browser, page, exec, h, show } = await open('/lite-notes?delay=600');
    const out = await h(async () => {
      const ex = window.agentTools.execute;
      return Promise.all([ex('notes_add_rows', { rows: [{ cells: [{ column: 'note', value: 'A' }] }], before: null, after: 1 }), ex('notes_delete_rows', { rowKeys: [5] }), ex('notes_add_rows', { rows: [{ cells: [{ column: 'note', value: 'B' }] }], before: 2, after: null })]);
    });
    show('[keyed delay] results', out);
    await page.waitForTimeout(1500);
    show('[keyed delay] rows', await h(() => window.rowsChangeLog.map((e) => `${e.length}: ${e.keys.slice(0, 8)}`)));
    show('[keyed delay] read', (await exec('notes_read_rows', { start: 0, count: 8, columns: ['id', 'note'] })).rows.map((r) => `${r.key}:${r.cells[1]}`).join(' '));
    await browser.close();
  }
})();