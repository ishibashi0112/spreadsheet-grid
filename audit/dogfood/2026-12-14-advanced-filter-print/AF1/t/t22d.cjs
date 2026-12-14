// 20,000 行の印刷の CPU プロファイル(上位の関数)
const { open } = require('./lib.cjs');
const hook = require('./printhook.cjs');
(async () => {
  const { browser, page } = await open({ init: hook });
  const g = (f, a) => page.evaluate(f, a);
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Profiler.enable'); await cdp.send('Profiler.setSamplingInterval', { interval: 1000 });
  await g(() => { window.__af1.grid().print({ title: '売上明細' }); });
  await page.waitForSelector('dialog.ssg-print-confirm[open]', { timeout: 10000 });
  await cdp.send('Profiler.start');
  await g(() => { window.__t1 = performance.now(); });
  await page.click('dialog.ssg-print-confirm[open] >> text=印刷する');
  await page.waitForFunction(() => window.__prints.length > 0, null, { timeout: 90000 });
  const { profile } = await cdp.send('Profiler.stop');
  const self = new Map(); const byId = new Map(profile.nodes.map((n) => [n.id, n]));
  const dt = profile.timeDeltas; const counts = new Map();
  profile.samples.forEach((id, i) => counts.set(id, (counts.get(id) || 0) + (dt[i] || 0)));
  for (const [id, us] of counts) { const n = byId.get(id); const k = `${n.callFrame.functionName || '(anon)'} ${n.callFrame.url.split('/').pop()}:${n.callFrame.lineNumber}`; self.set(k, (self.get(k) || 0) + us); }
  const top = [...self].sort((a, b) => b[1] - a[1]).slice(0, 15).map(([k, us]) => `${Math.round(us / 1000)}ms ${k}`);
  console.log('print at', Math.round(await g(() => window.__prints[0].t - window.__t1)));
  console.log(top.join('\n'));
  await browser.close();
})();
