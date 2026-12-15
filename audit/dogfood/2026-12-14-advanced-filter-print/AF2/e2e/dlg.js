const { open, waitRows } = require('./lib');
(async () => {
  const kill = setTimeout(() => { console.log('TIMEOUT'); process.exit(2); }, 90000);
  const { browser, page } = await open('/');
  await waitRows(page);
  const pr = page.evaluate(() => window.__af2.grid().print());
  await page.waitForSelector('dialog.ssg-print-confirm');
  console.log(await page.evaluate(() => {
    const d = document.querySelector('dialog.ssg-print-confirm');
    const cs = getComputedStyle(d);
    const before = d.getBoundingClientRect();
    const res = { open: d.open, modal: d.matches(':modal'), margin: cs.margin, inset: cs.inset, position: cs.position, parent: d.parentElement.className, before: [before.left, before.top, before.width] };
    // which rule sets margin 0?
    const rules = [];
    for (const sh of document.styleSheets) { try { for (const r of sh.cssRules) { const walk = (r) => { if (r.cssRules) [...r.cssRules].forEach(walk); if (r.selectorText && r.style && r.style.margin !== '' && d.matches(r.selectorText.replace(/::?[a-z-]+(\([^)]*\))?/g, (m) => (m.startsWith(':where') || m.startsWith(':is') || m.startsWith(':not') ? m : '')) || '*')) rules.push(r.selectorText.slice(0, 80) + ' => ' + r.style.margin); }; walk(r); } } catch (e) {} }
    res.rules = rules.slice(0, 10);
    d.style.margin = 'auto';
    const after = d.getBoundingClientRect();
    res.afterMarginAuto = [after.left, after.top, after.width];
    d.style.margin = '';
    return res;
  }));
  await page.getByRole('button', { name: 'Cancel' }).click();
  console.log(await pr);
  await browser.close();
  clearTimeout(kill);
})();
