const fs = require('fs');
const { open } = require('./lib.cjs');
const { openBuilder, rowAt, setRow, AF } = require('./aflib.cjs');
const AXE = fs.readFileSync('/tmp/dogfood-afp/AF3/app/node_modules/axe-core/axe.min.js', 'utf8');
async function axe(page, ctx) {
  await page.addScriptTag({ content: AXE });
  return page.evaluate(async (ctx) => {
    const r = await window.axe.run(ctx ? document.querySelector(ctx) : document, { resultTypes: ['violations'] });
    return r.violations.map((v) => ({ id: v.id, impact: v.impact, n: v.nodes.length, help: v.help, targets: v.nodes.slice(0, 4).map((n) => n.target.join(' ') + ' :: ' + (n.failureSummary || '').split('\n').slice(0, 3).join(' | ')) }));
  }, ctx);
}
(async () => {
  const forced = process.argv[2] === 'forced';
  const { browser, page, logs } = await open('fail=0&rows=20000', { context: forced ? { forcedColors: 'active' } : {} });
  if (forced) await page.emulateMedia({ forcedColors: 'active' });
  await openBuilder(page);
  // 条件 1: 部門 select で 2 つ選ぶ
  await page.getByRole('button', { name: '+ 条件' }).click();
  await setRow(page, 0, { col: 'dept' });
  await page.waitForTimeout(200);
  await rowAt(page, 0).locator('.ssg-advanced-filter-choice').nth(0).click();
  await rowAt(page, 0).locator('.ssg-advanced-filter-choice').nth(2).click();
  // 条件 2: 金額に読めない値
  await page.getByRole('button', { name: '+ 条件' }).click();
  await setRow(page, 1, { col: 'amount', value: 'abc' });
  // 条件 3: 摘要 空(未完成)
  await page.getByRole('button', { name: '+ 条件' }).click();
  await setRow(page, 2, { col: 'memo' });
  // 条件 4: 金額 正しい値
  await page.getByRole('button', { name: '+ 条件' }).click();
  await setRow(page, 3, { col: 'amount', value: '1000' });
  await page.keyboard.press('Tab');
  // まとまり
  await page.getByRole('button', { name: '+ まとまり' }).click();
  await page.waitForTimeout(300);
  const info = await page.evaluate(() => {
    const rows = [...document.querySelectorAll('[data-ssg-advanced-filter-row]')];
    return rows.map((r) => {
      const inputs = [...r.querySelectorAll('input')].map((i) => ({ v: i.value, inv: i.getAttribute('aria-invalid'), desc: i.getAttribute('aria-describedby'), descText: (i.getAttribute('aria-describedby') || '').split(' ').map((id) => document.getElementById(id)?.textContent).join('|') }));
      const cs = getComputedStyle(r);
      return { cls: r.className, label: r.getAttribute('aria-label'), role: r.getAttribute('role'), border: `${cs.borderTopStyle} ${cs.borderTopWidth} ${cs.borderTopColor} / outline ${cs.outlineStyle}`, inputs, pressed: [...r.querySelectorAll('[aria-pressed]')].map((b) => b.textContent + '=' + b.getAttribute('aria-pressed')).join(',') };
    });
  });
  console.log(JSON.stringify(info, null, 1));
  const applyState = await page.evaluate(() => { const b = document.querySelector('.ssg-advanced-filter-apply'); return { disabled: b.disabled, aria: b.getAttribute('aria-disabled'), text: b.textContent, state: document.querySelector('.ssg-advanced-filter-state')?.textContent, msgs: [...document.querySelectorAll('.ssg-advanced-filter [role=alert], .ssg-advanced-filter [aria-live]')].map((e) => e.className + ':' + e.textContent) }; });
  console.log('apply', JSON.stringify(applyState));
  const panel = await page.evaluate(() => { const af = document.querySelector('.ssg-advanced-filter'); let p = af; while (p && !(p.getAttribute('role') === 'dialog')) p = p.parentElement; return p ? '#' + (p.id || '') + '.' + p.className.split(' ')[0] : null; });
  console.log('panel', panel);
  console.log('AXE builder', JSON.stringify(await axe(page, null), null, 1));
  await page.screenshot({ path: `/tmp/dogfood-afp/AF3/shots/a11y-builder${forced ? '-forced' : ''}.png` });
  // 適用してチップ
  await page.keyboard.press('Escape');
  await page.waitForTimeout(300);
  // 印刷の確認(20,000 行)
  await page.evaluate(() => { window.__pr = window.__af3.grid.print(); });
  await page.waitForSelector('dialog.ssg-print-confirm[open]');
  await page.waitForTimeout(300);
  const dlg = await page.evaluate(() => { const d = document.querySelector('dialog.ssg-print-confirm'); const lab = document.getElementById(d.getAttribute('aria-labelledby'))?.textContent; const a = document.activeElement; return { modal: d.matches(':modal'), role: d.getAttribute('role'), lab, desc: document.getElementById(d.getAttribute('aria-describedby'))?.textContent, focus: a.className + ':' + a.textContent, rect: d.getBoundingClientRect().toJSON(), border: getComputedStyle(d).borderTopStyle + ' ' + getComputedStyle(d).borderTopWidth + ' ' + getComputedStyle(d).borderTopColor }; });
  console.log('dialog', JSON.stringify(dlg));
  const cs = await page.evaluate(() => { const d = document.querySelector('dialog.ssg-print-confirm'); const c = getComputedStyle(d); const b = getComputedStyle(d, '::backdrop'); return { margin: c.margin, inset: c.inset, pos: c.position, backdrop: b.backgroundColor }; });
  console.log('dialog css', JSON.stringify(cs));
  console.log('AXE dialog', JSON.stringify(await axe(page, null), null, 1));
  await page.screenshot({ path: `/tmp/dogfood-afp/AF3/shots/a11y-confirm${forced ? '-forced' : ''}.png` });
  // Tailwind の Preflight の * { margin: 0 } を外すと真ん中に出るか
  const fix = await page.evaluate(() => {
    const hits = [];
    const walk = (rules, sheet) => { for (let i = rules.length - 1; i >= 0; i--) { const r = rules[i]; if (r.cssRules && !r.selectorText) walk(r.cssRules, r); else if (r.selectorText && /^\*, ?::after, ?::before, ?::backdrop/.test(r.selectorText) && r.style.margin) { hits.push(r.selectorText + ' {margin:' + r.style.margin + '}'); r.style.removeProperty('margin'); } } };
    for (const sh of document.styleSheets) { try { walk(sh.cssRules, sh); } catch (e) { hits.push('err ' + e.message); } }
    const d = document.querySelector('dialog.ssg-print-confirm');
    return { hits, rect: d.getBoundingClientRect().toJSON(), margin: getComputedStyle(d).margin };
  });
  console.log('without preflight margin', JSON.stringify(fix));
  await page.screenshot({ path: `/tmp/dogfood-afp/AF3/shots/a11y-confirm-nopreflight${forced ? '-forced' : ''}.png` });
  await page.keyboard.press('Escape');
  console.log('result', JSON.stringify(await page.evaluate(() => window.__pr)));
  console.log(logs.filter((l) => !l.includes('DevTools') && !l.includes('[vite]')).join('\n'));
  await browser.close();
})();
