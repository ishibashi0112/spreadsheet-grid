const { chromium } = require('playwright');
(async () => {
  const b = await chromium.launch();
  for (const port of [5506, 5516]) {
    const p = await b.newPage({ viewport: { width: 1400, height: 900 } });
    const errs = [];
    p.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') errs.push(m.text().slice(0, 200)); });
    await p.goto(`http://localhost:${port}/`);
    await p.waitForSelector('.ssg-body-cell'); await p.waitForTimeout(800);
    const info = await p.evaluate(() => {
      const root = document.querySelector('.ssg-root');
      const rows = [...root.querySelectorAll('[role=row]')].slice(0, 8).map(r => r.getAttribute('data-row-key') + ' ' + (r.hasAttribute('data-ssg-group-row') ? 'G ' : '') + r.textContent.replace(/\s+/g, ' ').slice(0, 100));
      const g = window.__grid.current;
      return { rows, state: g.getState(), groupToggle: [...root.querySelectorAll('[data-ssg-group-row] button')].slice(0, 2).map(e => e.outerHTML.slice(0, 200)), detailToggle: [...root.querySelectorAll('[data-ssg-detail-toggle], .ssg-detail-toggle')].slice(0,1).map(e=>e.outerHTML.slice(0,300)) };
    });
    console.log(port, JSON.stringify(info, null, 1).slice(0, 3000));
    console.log('errs', errs.slice(0, 5));
    await p.close();
  }
  await b.close();
})();
