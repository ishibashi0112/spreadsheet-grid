// 新しい props を書かない 100 万行の表の速さ(1.20.0 と比べる)
const { open } = require('./lib.cjs');
(async () => {
  for (let run = 0; run < 2; run++) {
    const { browser, page, loadMs } = await open('plain&fail=0');
    await page.waitForTimeout(1500);
    const r = await page.evaluate(async () => {
      const g = window.__af3.grid;
      const wait = (pred) => new Promise((res) => { const t0 = performance.now(); const tick = () => (pred() || performance.now() - t0 > 20000 ? res(Math.round(performance.now() - t0)) : requestAnimationFrame(tick)); tick(); });
      const key0 = () => g.getExportData({ rows: { start: 0, count: 1 }, includeRowKeys: true }).rowKeys[0];
      const out = {};
      let t0 = performance.now();
      g.applyState({ filters: { globalText: '', columnFilters: { dept: { kind: 'set', mode: 'include', values: ['営業部'] } } } });
      await wait(() => g.getRowCounts().shown < 1000000);
      out.colFilter = Math.round(performance.now() - t0);
      t0 = performance.now();
      const k0 = key0(); out.k0 = k0;
      g.applyState({ sort: [{ columnKey: 'amount', direction: 'desc' }] });
      await wait(() => key0() !== k0); out.k1 = key0();
      out.sort = Math.round(performance.now() - t0);
      t0 = performance.now();
      const before = g.getRowCounts().shown;
      g.applyState({ filters: { globalText: '山田', columnFilters: { dept: { kind: 'set', mode: 'include', values: ['営業部'] } } } });
      await wait(() => g.getRowCounts().shown !== before);
      out.global = Math.round(performance.now() - t0);
      out.counts = g.getRowCounts();
      out.heap = Math.round(performance.memory.usedJSHeapSize / 1048576);
      return out;
    });
    console.log('run', run, 'load', loadMs, JSON.stringify(r));
    await browser.close();
  }
})();
