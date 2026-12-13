const { open } = require('../scripts/lib.cjs');
(async () => {
  const { browser, page } = await open('rowEdit=1&n=1000&h=dense', { reducedMotion: 'reduce' });
  await page.evaluate(() => { const g = window.__rh3.gridRef.current; g.setActiveCell({ row: 4, col: 4 }); g.focus(); });
  await page.keyboard.press('F2'); await page.waitForTimeout(300);
  await page.keyboard.press('Control+a'); await page.keyboard.press('Backspace');
  await page.keyboard.press('Tab'); await page.waitForTimeout(100); await page.keyboard.press('Control+a'); await page.keyboard.type('0');
  await page.keyboard.press('Enter'); await page.waitForTimeout(400);
  const r = await page.evaluate(() => {
    const cells = [...document.querySelectorAll('.ssg-body-cell--row-edit-error')];
    const out = cells.map((c) => { const attrs = {}; for (const a of c.attributes) if (/aria|title|role|tabindex|id/.test(a.name)) attrs[a.name] = a.value; return { key: c.getAttribute('data-ssg-col-key'), attrs, inner: c.innerHTML.slice(0, 300) }; });
    const ed = document.activeElement; const ea = {}; for (const a of ed.attributes) ea[a.name] = a.value;
    const shell = document.querySelector('.ssg-shell'); const sa = {}; for (const a of shell.attributes) if (/aria/.test(a.name)) sa[a.name] = a.value;
    const ad = sa['aria-activedescendant'] && document.getElementById(sa['aria-activedescendant']);
    return { out, editor: ea, shell: sa, activedesc: ad ? { key: ad.getAttribute('data-ssg-col-key'), attrs: [...ad.attributes].filter((a) => /aria/.test(a.name)).map((a) => a.name + '=' + a.value) } : null, strip: document.querySelector('.ssg-row-edit-strip')?.outerHTML.slice(0, 1200), sc: (() => { const s = document.querySelector('.ssg-scroll-container'); return s.getAttribute('role') + ' / parent ' + s.parentElement.getAttribute('role') + ' / stripParent ' + document.querySelector('.ssg-row-edit-strip').parentElement.className.slice(0, 60) + ' role=' + document.querySelector('.ssg-row-edit-strip').parentElement.getAttribute('role'); })() };
  });
  console.log(JSON.stringify(r, null, 1));
  await page.screenshot({ path: '/tmp/dogfood-rh/RH3/shots/rh3-rowedit-error-dense.png', clip: { x: 0, y: 90, width: 1400, height: 420 } });
  await browser.close();
})();
