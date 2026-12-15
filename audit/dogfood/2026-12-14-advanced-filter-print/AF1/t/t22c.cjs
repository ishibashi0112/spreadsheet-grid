// 20,000 行の印刷: 押してから iframe が入るまで / iframe の load / print まで
const { open } = require('./lib.cjs');
const hook = require('./printhook.cjs');
const mo = () => { window.__ev = []; new MutationObserver((ms) => { for (const m of ms) for (const n of m.addedNodes) if (n.tagName === 'IFRAME') { window.__ev.push(['iframe+', performance.now()]); n.addEventListener('load', () => window.__ev.push(['load', performance.now()])); } }).observe(document.documentElement, { childList: true, subtree: true });
  const ow = Document.prototype.write; Document.prototype.write = function (...a) { window.__ev.push(['write<', performance.now()]); const r = ow.apply(this, a); window.__ev.push(['write>', performance.now()]); return r; };
  const oc = Document.prototype.close; Document.prototype.close = function () { window.__ev.push(['close<', performance.now()]); const r = oc.call(this); window.__ev.push(['close>', performance.now()]); return r; }; };
(async () => {
  const { browser, page } = await open({ init: [hook, mo].map((f) => `(${f})();`).join('\n') });
  const g = (f, a) => page.evaluate(f, a);
  await g(() => { window.__af1.grid().print({ title: '売上明細' }); });
  await page.waitForSelector('dialog.ssg-print-confirm[open]', { timeout: 10000 });
  await g(() => { window.__ev.length = 0; window.__t1 = performance.now(); });
  await page.click('dialog.ssg-print-confirm[open] >> text=印刷する');
  await page.waitForFunction(() => window.__prints.length > 0, null, { timeout: 90000 });
  console.log(await g(() => [...window.__ev.map(([k, t]) => `${k} ${Math.round(t - window.__t1)}`), `print ${Math.round(window.__prints[0].t - window.__t1)}`].join(' | ')));
  await browser.close();
})();
