const { open } = require('./lib.cjs');
(async () => {
  const { browser, exec } = await open('/?cfg=b');
  await exec('sales_set_view', { mode: 'replace', filters: [], sort: [{ column: 'id', direction: 'asc' }], search: null, hide: [], show: [] });
  const keys = [];
  for (let s = 0; s < 600; s += 50) { const r = await exec('sales_read_rows', { start: s, count: 50, columns: ['id'] }); keys.push(...r.rows.map((x) => [x.key, x.group])); }
  const resets = []; for (let i = 1; i < keys.length; i++) if (keys[i][0] < keys[i - 1][0]) resets.push([i, keys[i - 1][0], keys[i][0], keys[i][1]]);
  console.log('resets (index, prevId, id, group):', JSON.stringify(resets));
  await browser.close();
})();