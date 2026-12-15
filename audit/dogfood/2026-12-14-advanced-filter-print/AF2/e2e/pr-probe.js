const { open, waitRows } = require('./lib');
const log = (...a) => console.log(a.map((x) => (typeof x === 'string' ? x : JSON.stringify(x))).join(' '));
(async () => {
  const { browser, page, logs } = await open('/');
  setTimeout(() => { console.log('TIMEOUT'); browser.close(); process.exit(2); }, 60000);
  await waitRows(page);
  await page.evaluate(() => window.__af2.grid().applyState({ filters: { advancedFilter: { join: 'and', items: [ { columnKey: 'region', filter: { kind: 'set', values: ['EMEA'] } }, { columnKey: 'stage', filter: { kind: 'set', values: ['Negotiation'] } }, { columnKey: 'amount', filter: { kind: 'numberSet', condition: { mode: 'comparison', operator: '>=', value: 400000 }, set: null } } ] } } }));
  await page.waitForTimeout(300);
  await page.evaluate(() => {
    window.__prints = [];
    const mo = new MutationObserver((muts) => { for (const m of muts) { for (const n of m.addedNodes) if (n.tagName === 'IFRAME') { window.__prints.push({ added: Math.round(performance.now()), attrs: [...n.attributes].map((a) => a.name + '=' + a.value.slice(0, 80)) }); } for (const n of m.removedNodes) if (n.tagName === 'IFRAME') window.__prints.push({ removed: Math.round(performance.now()) }); } });
    mo.observe(document.documentElement, { childList: true, subtree: true });
  });
  const res = await page.evaluate(async () => {
    const t = performance.now();
    const p = window.__af2.grid().print({ title: 'Probe' });
    const frames = [...document.querySelectorAll('iframe')].map((f) => ({ html: f.contentDocument && f.contentDocument.documentElement.outerHTML.length }));
    const r = await Promise.race([p, new Promise((res) => setTimeout(() => res('pending>5s'), 5000))]);
    return { r, ms: Math.round(performance.now() - t), framesSync: frames, framesAfter: document.querySelectorAll('iframe').length };
  });
  log('print result', res);
  log('mutations', await page.evaluate(() => window.__prints));
  await page.waitForTimeout(1500);
  log('iframes after 1.5s', await page.evaluate(() => document.querySelectorAll('iframe').length));
  console.log(logs.filter((l) => !l.includes('React DevTools') && !l.includes('[HMR]')).join('\n'));
  await browser.close();
  process.exit(0);
})();
