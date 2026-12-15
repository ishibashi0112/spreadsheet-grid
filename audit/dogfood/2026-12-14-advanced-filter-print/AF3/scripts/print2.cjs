// 組み合わせごとの印刷
const { open } = require('./lib.cjs');
const P = require('./printlib.cjs');
const log = (...a) => console.log(...a);
const only = process.argv[2];
const AF2DAYS = { join: 'and', items: [{ columnKey: 'date', filter: { kind: 'dateSet', condition: { mode: 'range', from: '2026-03-01', to: '2026-03-02' }, set: null } }] };
const AF1DAY_EIGYO = { join: 'and', items: [{ columnKey: 'date', filter: { kind: 'dateSet', condition: { mode: 'range', from: '2026-03-01', to: '2026-03-01' }, set: null } }, { columnKey: 'dept', filter: { kind: 'set', values: ['営業部', '経理部'] } }] };

const configs = [
  { name: 'group', q: 'rowGroup', af: AF2DAYS, opts: {} },
  { name: 'tree', q: 'tree', af: AF1DAY_EIGYO, opts: {} },
  { name: 'span', q: 'spanRows', af: AF2DAYS, opts: {} },
  { name: 'label', q: 'labelRow', af: { join: 'or', items: [{ columnKey: 'date', filter: { kind: 'dateSet', condition: { mode: 'range', from: '2026-02-28', to: '2026-03-01' }, set: null } }] }, opts: {} },
  { name: 'pinned', q: 'pinnedTotal', af: AF2DAYS, opts: {} },
  { name: 'cgcf', q: 'columnGroups&conditionalFormat', af: AF2DAYS, opts: { orientation: 'landscape' } },
  { name: 'page', q: 'pagination&pinnedTotal', af: AF2DAYS, opts: { scope: 'page' } },
  { name: 'wrap', q: 'rowHeight', af: { join: 'and', items: [{ columnKey: 'memo', filter: { kind: 'text', value: '打ち合わせ' } }, { columnKey: 'date', filter: { kind: 'dateSet', condition: { mode: 'range', from: '2026-03-01', to: '2026-03-31' }, set: null } }] }, opts: {} },
];

(async () => {
  for (const c of configs) {
    if (only && c.name !== only) continue;
    const { browser, page, logs } = await open(`fail=0&${c.q}`);
    await P.installPrintSpy(page);
    await page.waitForTimeout(c.name === 'tree' ? 3000 : 500);
    await page.evaluate((af) => window.__af3.grid.applyState({ filters: { advancedFilter: af } }), c.af);
    await page.waitForTimeout(1500);
    if (c.name === 'page') {
      await page.evaluate(() => window.__af3.grid.setPage(2));
      await page.waitForTimeout(500);
    }
    const counts = await page.evaluate(() => window.__af3.grid.getRowCounts());
    await page.screenshot({ path: `/tmp/dogfood-afp/AF3/shots/pr-${c.name}-screen.png` });
    const res = await page.evaluate(async (opts) => { const s = performance.now(); const x = await window.__af3.grid.print({ title: '取引明細', ...opts }); return { x, ms: Math.round(performance.now() - s) }; }, c.opts);
    await page.waitForTimeout(500);
    const html = await page.evaluate(() => window.__prints.at(-1)?.html);
    log(`== ${c.name}`, JSON.stringify(counts), JSON.stringify(res), 'html', html?.length);
    if (html) {
      const info = await page.evaluate((h) => {
        const d = new DOMParser().parseFromString(h, 'text/html');
        const trs = [...d.querySelectorAll('tbody tr')];
        return {
          summary: [...d.body.querySelectorAll('*')].filter((e) => e.children.length === 0 && /行/.test(e.textContent) && /印刷/.test(e.textContent)).map((e) => e.textContent)[0],
          theadRows: d.querySelectorAll('thead tr').length,
          tbodyRows: trs.length,
          tfoot: d.querySelectorAll('tfoot tr').length,
          first5: trs.slice(0, 5).map((tr) => [...tr.cells].map((td) => td.textContent + (td.rowSpan > 1 ? `{r${td.rowSpan}}` : '') + (td.colSpan > 1 ? `{c${td.colSpan}}` : '') + (td.style.paddingLeft ? `{pl:${td.style.paddingLeft}}` : '')).join('|')),
          last3: trs.slice(-3).map((tr) => [...tr.cells].map((td) => td.textContent + (td.rowSpan > 1 ? `{r${td.rowSpan}}` : '')).join('|')),
          thead: [...d.querySelectorAll('thead tr')].map((tr) => [...tr.cells].map((td) => td.textContent + (td.colSpan > 1 ? `{c${td.colSpan}}` : '') + (td.rowSpan > 1 ? `{r${td.rowSpan}}` : '')).join('|')),
          bgColors: [...new Set([...d.querySelectorAll('td')].map((td) => td.style.backgroundColor).filter(Boolean))].slice(0, 8),
        };
      }, html);
      log(JSON.stringify(info, null, 1));
      log('pdf', await P.htmlToPng(browser, html, `pr-${c.name}`, 2));
    }
    log('LOGS ' + logs.filter((l) => !l.includes('[vite]') && !l.includes('DevTools')).join('\n'));
    await browser.close();
  }
})().catch((e) => { console.error(e); process.exit(1); });
