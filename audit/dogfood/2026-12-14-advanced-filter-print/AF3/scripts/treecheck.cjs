const { open } = require('./lib.cjs');
const AF = { join: 'or', items: [
  { columnKey: 'dept', filter: { kind: 'set', mode: 'include', values: ['営業部'] } },
  { columnKey: 'amount', filter: { kind: 'number', raw: '300000 以上', parsed: { mode: 'comparison', operator: '>=', value: 300000 } } },
] };
(async () => {
  const { browser, page } = await open('fail=0&tree');
  const r = await page.evaluate(async (AF) => {
    const g = window.__af3.grid;
    const rows = window.__af3.rows;
    const m = (x) => x.dept === '営業部' || (x.amount != null && x.amount >= 300000);
    const tree = []; let i = 0, v = 0;
    while (i < rows.length) { const first = rows[i]; let size = 1 + ((i * 7) % 6); let end = i + 1; while (end < rows.length && end - i < size && rows[end].date === first.date && rows[end].dept === first.dept) end++; v++; const vid = 'V' + String(v).padStart(6, '0'); tree.push({ id: vid, dept: first.dept, amount: null }); for (let k = i; k < end; k++) tree.push({ ...rows[k], parentId: vid }); i = end; }
    const parents = new Map();
    for (const x of tree) if (!x.parentId) parents.set(x.id, x);
    const parentMatched = new Set();
    for (const p of parents.values()) if (m(p)) parentMatched.add(p.id);
    const shownParents = new Set(parentMatched);
    let children = 0;
    for (const x of tree) if (x.parentId) { if (parentMatched.has(x.parentId) || m(x)) { children++; shownParents.add(x.parentId); } }
    const sample = tree.length;
    g.applyState({ filters: { ...g.getState().filters, advancedFilter: AF } });
    await new Promise((r) => setTimeout(r, 2000));
    return { expected: children + shownParents.size, parentsMatchedOwn: parentMatched.size, shownParents: shownParents.size, children, got: g.getRowCounts(), sample };
  }, AF);
  console.log(JSON.stringify(r));
  await browser.close();
})();
