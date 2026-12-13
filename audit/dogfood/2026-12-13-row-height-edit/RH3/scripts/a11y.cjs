const { open } = require('./lib.cjs');
const fs = require('fs');
const AXE = fs.readFileSync('/tmp/dogfood-rh/RH3/app/node_modules/axe-core/axe.min.js', 'utf8');
const Q = process.env.Q || 'rowEdit=1&n=1000';
(async () => {
  const { browser, page } = await open(Q, { reducedMotion: 'reduce', forcedColors: process.env.FC ? 'active' : undefined });
  await page.addScriptTag({ content: AXE });
  const run = async (label) => {
    const r = await page.evaluate(async () => {
      const res = await window.axe.run(document.querySelector('.ssg-root') || document, { resultTypes: ['violations'] });
      return res.violations.map((v) => ({ id: v.id, impact: v.impact, n: v.nodes.length, help: v.help, ex: v.nodes.slice(0, 2).map((n) => n.target.join(' ') + ' :: ' + (n.failureSummary || '').replace(/\n/g, ' ').slice(0, 220)) }));
    });
    console.log(`--- axe ${label}: ${r.length} violations`);
    for (const v of r) console.log(JSON.stringify(v));
  };
  await run('normal');
  await page.evaluate(() => { const g = window.__rh3.gridRef.current; g.setActiveCell({ row: 4, col: 4 }); g.focus(); });
  await page.keyboard.press('F2'); await page.waitForTimeout(300);
  await run('row editing');
  await page.keyboard.press('Control+a'); await page.keyboard.press('Backspace');
  await page.keyboard.press('Tab'); await page.keyboard.press('Control+a'); await page.keyboard.type('0');
  await page.keyboard.press('Enter'); await page.waitForTimeout(400);
  await run('row edit error');
  const sem = await page.evaluate(() => {
    const s = document.querySelector('.ssg-row-edit-strip');
    const errs = [...document.querySelectorAll('.ssg-body-cell--row-edit-error')].map((c) => ({ key: c.getAttribute('data-ssg-col-key'), invalid: c.getAttribute('aria-invalid'), desc: c.getAttribute('aria-describedby'), descText: (c.getAttribute('aria-describedby') || '').split(' ').map((id) => document.getElementById(id)?.innerText).join(' / '), role: c.getAttribute('role') }));
    const ed = document.activeElement;
    return { strip: { role: s.getAttribute('role'), label: s.getAttribute('aria-label'), live: [...s.querySelectorAll('[aria-live]')].map((l) => l.getAttribute('aria-live') + ':' + l.getAttribute('role') + ':' + l.innerText.replace(/\n/g, ' ')), buttons: [...s.querySelectorAll('button')].map((b) => b.innerText.replace(/\n/g, ' ') + ' ks=' + b.getAttribute('aria-keyshortcuts') + ' label=' + b.getAttribute('aria-label')) }, errs, editor: { tag: ed.tagName, label: ed.getAttribute('aria-label'), invalid: ed.getAttribute('aria-invalid'), desc: ed.getAttribute('aria-describedby'), descText: (ed.getAttribute('aria-describedby') || '').split(' ').map((id) => document.getElementById(id)?.innerText).join(' / ') }, rowAria: [...document.querySelectorAll('.ssg-body-row--row-editing')].map((r) => r.getAttribute('data-pane') + ':' + r.getAttribute('aria-rowindex') + ':' + r.getAttribute('role') + ':selected=' + r.getAttribute('aria-selected')) };
  });
  console.log('semantics', JSON.stringify(sem, null, 1));
  if (process.env.FC) await page.screenshot({ path: '/tmp/dogfood-rh/RH3/shots/rowedit-forced-colors.png', clip: { x: 0, y: 100, width: 1400, height: 600 } });
  else await page.screenshot({ path: '/tmp/dogfood-rh/RH3/shots/rowedit-error.png', clip: { x: 0, y: 100, width: 1400, height: 600 } });
  await browser.close();
})();
