const { open, readRows } = require('./lib.cjs');
(async () => {
  const t0 = Date.now();
  const { browser, page, consoleMsgs } = await open(process.argv[2] || '');
  console.log('open ms', Date.now() - t0);
  const info = await page.evaluate(() => {
    const row = document.querySelector('.ssg-body-row[data-row-index]');
    const attrs = [...row.attributes].map((a) => `${a.name}=${a.value}`);
    const cell = row.querySelector('.ssg-body-cell');
    const cattrs = cell ? [...cell.attributes].map((a) => `${a.name}=${a.value}`) : [];
    const panes = [...document.querySelectorAll('[data-pane]')].map((p) => p.getAttribute('data-pane') + ':' + p.className);
    const root = document.querySelector('.ssg-root');
    const scrollers = [...document.querySelectorAll('*')].filter((e) => e.scrollHeight > e.clientHeight + 10 && getComputedStyle(e).overflowY !== 'visible').map((e) => `${e.className} sh=${e.scrollHeight} ch=${e.clientHeight}`);
    return { attrs, cattrs, panes: panes.slice(0, 10), rootCls: root?.className, scrollers, stats: { ...window.__rh3.stats } };
  });
  console.log(JSON.stringify(info, null, 1));
  const rows = await readRows(page);
  console.log(rows.slice(0, 8).map((r) => `${r.idx} key=${r.key} aria=${r.aria} top=${r.tops} h=${r.heights} panes=${r.panes}`).join('\n'));
  await page.screenshot({ path: '/tmp/dogfood-rh/RH3/shots/probe.png' });
  console.log(consoleMsgs);
  await browser.close();
})();
