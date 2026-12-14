const { counts, viewIds, logs } = require('./lib.cjs');
const rowSel = (i, s) => `.ssg-advanced-filter-items .ssg-advanced-filter-row >> nth=${i} >> ${s}`;
async function expected(page, fnSrc) {
  return page.evaluate((src) => { const f = eval(src); return window.__af1.rows().filter(f).map((r) => r.id); }, fnSrc);
}
async function cmp(page, name, fnSrc) {
  const got = await viewIds(page); const exp = await expected(page, fnSrc);
  const g = new Set(got), e = new Set(exp);
  const missing = exp.filter((x) => !g.has(x)), extra = got.filter((x) => !e.has(x));
  const ok = missing.length === 0 && extra.length === 0;
  console.log(`${ok ? 'OK ' : 'NG '} ${name}: got ${got.length} exp ${exp.length} missing ${missing.length} extra ${extra.length}`, missing.slice(0, 3), extra.slice(0, 3));
  return ok;
}
async function ui(page) {
  return page.evaluate(() => ({
    status: document.querySelector('.ssg-advanced-filter-state')?.textContent,
    chipbar: document.querySelector('.ssg-filter-chip-bar, [class*=chip-bar]')?.innerText.replace(/\n/g, ' | '),
    summary: [...document.querySelectorAll('.ssg-root [aria-haspopup=dialog]')].map((e) => e.textContent).join(' / '),
    tabFilter: document.querySelector('[role=tab]')?.textContent,
  }));
}
module.exports = { rowSel, expected, cmp, ui };
