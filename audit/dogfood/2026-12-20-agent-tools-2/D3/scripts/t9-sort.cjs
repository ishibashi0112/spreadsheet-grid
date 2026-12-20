const { open, j } = require('./lib.cjs');
(async () => {
  {
    const { browser, page, exec, h, logs } = await open('/');
    const run = async (label, name, input) => {
      const out = await exec(name, input);
      console.log(`--- ${label}: ${name} ${JSON.stringify(input)}\n${JSON.stringify(out).slice(0, 900)}`);
      return out;
    };
    const base = { filters: [], sort: null, search: null, hide: [], show: [] };
    await run('sort amount desc', 'sales_set_view', { ...base, mode: 'replace', sort: [{ column: 'amount', direction: 'desc' }] });
    let gv = await exec('sales_get_view', {});
    console.log('groups order', gv.view.rowGroups.groups.map((g) => g.path).join(' | '));
    console.log('view.sort', JSON.stringify(gv.view.sort));
    await run('read', 'sales_read_rows', { start: 0, count: 3, columns: ['id', 'amount'] });
    console.log('screen group order', await h(() => window.gridHandle.getGroupRows().map((g) => g.label).join(',')));
    await run('sort region desc', 'sales_set_view', { ...base, mode: 'replace', sort: [{ column: 'region', direction: 'desc' }] });
    gv = await exec('sales_get_view', {});
    console.log('groups order', gv.view.rowGroups.groups.filter((g) => g.column === 'region').map((g) => g.path).join(' | '));
    await run('sort cost (hidden)', 'sales_set_view', { ...base, mode: 'refine', sort: [{ column: 'cost', direction: 'asc' }] });
    await run('filter cost (hidden)', 'sales_set_view', { ...base, mode: 'refine', filters: [{ column: 'cost', op: '>', value: '100', to: null, values: null, join: null }] });
    await run('filter region in', 'sales_set_view', { ...base, mode: 'replace', filters: [{ column: 'region', op: 'equals', value: '関東', to: null, values: null, join: null }] });
    await run('filter region equals code', 'sales_set_view', { ...base, mode: 'replace', filters: [{ column: 'region', op: 'equals', value: 'kanto', to: null, values: null, join: null }] });
    gv = await exec('sales_get_view', {});
    console.log('groups', gv.view.rowGroups.groups.map((g) => g.path + ':' + g.rows).join(' | '), 'filters', JSON.stringify(gv.view.filters));
    await page.waitForTimeout(300);
    await page.screenshot({ path: 'shot-filter-kanto.png' });
    await run('filter prefecture contains 京', 'sales_set_view', { ...base, mode: 'replace', filters: [{ column: 'prefecture', op: 'contains', value: '京', to: null, values: null, join: null }] });
    gv = await exec('sales_get_view', {});
    console.log('groups', gv.view.rowGroups.groups.map((g) => g.path + ':' + g.rows).join(' | '));
    await run('hide amount (not allowed)', 'sales_set_view', { ...base, mode: 'refine', hide: ['amount'] });
    await run('search (not allowed)', 'sales_set_view', { ...base, mode: 'refine', search: '兵庫' });
    // human-side: filter by cost and sort by cost and search
    await h(() => window.gridHandle.applyState({ filters: { columns: { cost: { kind: 'numberSet', op: '>', value: 500000 } } }, sort: [{ columnKey: 'cost', direction: 'desc' }] }));
    await page.waitForTimeout(200);
    gv = await exec('sales_get_view', {});
    console.log('after human cost filter/sort', JSON.stringify({ other: gv.otherConditions, filters: gv.view.filters, sort: gv.view.sort, rc: gv.rowCounts }));
    console.log('state', await h(() => JSON.stringify(window.gridHandle.getState().filters)));
    console.log('LOGS', logs.filter((l) => !l.includes('[HMR]') && !l.includes('React DevTools')).join('\n'));
    await browser.close();
  }
  {
    const { browser, exec } = await open('/?cfg=b');
    const base = { filters: [], sort: null, search: null, hide: [], show: [] };
    await exec('sales_set_view', { ...base, mode: 'replace', sort: [{ column: 'id', direction: 'asc' }] });
    const gv = await exec('sales_get_view', {});
    console.log('B view.sort', JSON.stringify(gv.view.sort), 'other', JSON.stringify(gv.otherConditions));
    const rr = await exec('sales_read_rows', { start: 0, count: 50, columns: ['id'] });
    console.log('B ids in 関西 with sort id asc:', rr.rows.map((r) => r.key).join(','));
    await browser.close();
  }
})();