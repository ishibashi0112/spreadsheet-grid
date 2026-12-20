// /lite の ?export=0(exportFeature なし)と ?ro=1(読み取り専用)
const { open } = require('./lib.cjs');
(async () => {
  {
    const { browser, page, exec, h, show, clean } = await open('/lite?export=0');
    show('[noexport] read_rows', await exec('lite_read_rows', { start: 0, count: 2, columns: null }));
    const add = await exec('lite_add_rows', { rows: [{ cells: [{ column: 'note', value: 'x' }] }], before: 3, after: null });
    show('[noexport] add_rows before 3', add);
    show('[noexport] activeCell', await h(() => window.grid.getActiveCell()));
    show('[noexport] visible range', await h(() => window.grid.getVisibleRowRange()));
    show('[noexport] delete added', await exec('lite_delete_rows', { rowKeys: add.rowKeys }));
    show('[noexport] handle deleteRows(added)', await h((k) => window.grid.deleteRows(k), add.rowKeys));
    show('[noexport] rowsChangeLog', await h(() => (window.rowsChangeLog ?? []).map((e) => e.length)));
    show('console', clean().filter((l) => !l.includes('enableContextMenu') && !l.includes('cellNotes') && !l.includes('onCellNotesChange')).join('\n'));
    await browser.close();
  }
  {
    const { browser, exec, h, show } = await open('/lite?ro=1');
    show('[ro] caps', await h(() => window.grid.getCapabilities()));
    show('[ro] add_rows', await exec('lite_add_rows', { rows: [{ cells: [] }], before: null, after: null }));
    show('[ro] delete_rows', await exec('lite_delete_rows', { rowKeys: [1] }));
    show('[ro] handle insertRows', await h(() => window.grid.insertRows({ count: 1 })));
    show('[ro] handle deleteRows', await h(() => window.grid.deleteRows([1])));
    show('[ro] confirmLog', await h(() => window.confirmLog ?? null));
    await browser.close();
  }
})();