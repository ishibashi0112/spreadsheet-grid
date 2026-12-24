const { open } = require('./lib.cjs');
(async () => { const g = await open(); const r = await g.page.evaluate(() => JSON.stringify(window.__app.agentTools.definitions.find((d) => d.name === 'deals_find_rows'))); console.log(r.slice(0, 5000));
for (const w of [{ column: 'status', op: 'in', values: ['見積'] }, { column: 'status', op: 'equals', values: ['見積'] }, { column: 'status', op: 'equals', value: '見積' }]) console.log(JSON.stringify(await g.tool('find_rows', { where: [w], totals: null, groupBy: null, start: 0, count: 1, columns: null })).slice(0, 700)); await g.browser.close(); })();
