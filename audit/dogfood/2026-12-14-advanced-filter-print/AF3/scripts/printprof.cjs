// 12k 行の印刷の CPU プロファイル(どこに時間がかかるか)
const { open } = require('./lib.cjs');
(async () => {
  const { browser, page } = await open('fail=0');
  await page.evaluate(() => window.__af3.grid.applyState({ filters: { advancedFilter: { join: 'and', items: [{ columnKey: 'date', filter: { kind: 'dateSet', condition: { mode: 'range', from: '2026-03-01', to: '2026-03-09' }, set: null } }] } } }));
  await page.waitForTimeout(1500);
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Profiler.enable');
  await cdp.send('Profiler.setSamplingInterval', { interval: 1000 });
  await page.evaluate(() => { window.__pp = window.__af3.grid.print({ title: '取引明細' }); });
  await page.waitForSelector('.ssg-print-confirm-continue');
  await cdp.send('Profiler.start');
  const t0 = Date.now();
  await page.locator('.ssg-print-confirm-continue').click();
  await page.evaluate(async () => await window.__pp);
  const wall = Date.now() - t0;
  const { profile } = await cdp.send('Profiler.stop');
  const byId = new Map(profile.nodes.map((n) => [n.id, n]));
  const self = new Map();
  const dt = profile.timeDeltas;
  profile.samples.forEach((id, i) => { const n = byId.get(id); const k = `${n.callFrame.functionName || '(anon)'} ${n.callFrame.url.split('/').pop()}:${n.callFrame.lineNumber}`; self.set(k, (self.get(k) || 0) + (dt[i] || 0)); });
  const top = [...self.entries()].sort((a, b) => b[1] - a[1]).slice(0, 15).map(([k, v]) => `${Math.round(v / 1000)}ms ${k}`);
  console.log('wall', wall); console.log(top.join('\n'));
  await browser.close();
})();
