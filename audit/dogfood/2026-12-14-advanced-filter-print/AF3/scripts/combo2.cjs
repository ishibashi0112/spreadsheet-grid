// 詳細フィルター × ページ送り / 行グループ / 月の区切り / ツリー(本番・100 万行)
const { open } = require('./lib.cjs');
const AF = { join: 'or', items: [
  { columnKey: 'dept', filter: { kind: 'set', mode: 'include', values: ['営業部'] } },
  { columnKey: 'amount', filter: { kind: 'number', raw: '300000 以上', parsed: { mode: 'comparison', operator: '>=', value: 300000 } } },
] };
(async () => {
  for (const q of ['pagination', 'rowGroup', 'labelRow', 'tree']) {
    const { browser, page, logs, loadMs } = await open(`fail=0&${q}`);
    await page.waitForTimeout(800);
    const r = await page.evaluate(async ({ AF, q }) => {
      const g = window.__af3.grid;
      const out = { before: g.getRowCounts() };
      if (q === 'pagination') { g.setPage(5); await new Promise((r) => setTimeout(r, 200)); out.pageBefore = g.getPageInfo(); }
      const t0 = performance.now();
      g.applyState({ filters: { ...g.getState().filters, advancedFilter: AF } });
      await new Promise((r) => setTimeout(r, 1500));
      out.applyMs = Math.round(performance.now() - t0);
      out.after = g.getRowCounts();
      if (q === 'pagination') out.pageAfter = g.getPageInfo();
      const ex = g.getExportData({ rows: { start: 0, count: 6 }, includeRowKeys: true });
      out.head = ex.rowKeys;
      out.top = document.querySelector('.ssg-bar--top')?.textContent;
      out.chip = document.querySelector('.ssg-filter-chip--advanced')?.textContent;
      // 期待(データ行)
      const rows = window.__af3.rows;
      out.expectedLeaf = rows.filter((x) => x.kind !== 'label' && (x.dept === '営業部' || (x.amount != null && x.amount >= 300000))).length;
      return out;
    }, { AF, q });
    console.log(q, 'load', loadMs, JSON.stringify(r).slice(0, 900));
    await page.screenshot({ path: `/tmp/dogfood-afp/AF3/shots/combo2-${q}.png` });
    const errs = logs.filter((l) => /error|warn/i.test(l) && !l.includes('DevTools'));
    if (errs.length) console.log(' logs', errs.slice(0, 5).join('\n'));
    await browser.close();
  }
})();
