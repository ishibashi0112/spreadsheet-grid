const { chromium } = require('playwright');
(async () => {
  const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: 900, height: 600 } }); const c = []; p.on('console', (x) => ['error', 'warning'].includes(x.type()) && c.push(x.text().slice(0, 200))); p.on('pageerror', (e) => c.push('PAGEERROR ' + String(e.stack).slice(0, 300)));
  await p.goto('http://127.0.0.1:5320/?m=fill'); await p.waitForSelector('.ssg-body-cell'); await p.waitForTimeout(500);
  const cell = (r, i) => p.locator(`.ssg-body-row[data-pane=center][data-row-index="${r}"] .ssg-body-cell`).nth(i);
  const drag = async (a, z) => { const A = await a.boundingBox(), Z = await z.boundingBox(); await p.mouse.move(A.x + A.width / 2, A.y + A.height / 2); await p.mouse.down(); await p.mouse.move(Z.x + Z.width / 2, Z.y + Z.height / 2, { steps: 5 }); await p.mouse.up(); await p.waitForTimeout(300); };
  await drag(cell(0, 1), cell(2, 1)); await drag(p.locator('.ssg-fill-handle').first(), cell(8, 1)); console.log('text fill', await p.evaluate(() => window.rows.map((r) => r.t).join(',')), c);
  for (const k of ['constructor', 'toString', '__proto__']) { c.length = 0; await p.goto('http://127.0.0.1:5320/?m=ctor&hf=1&k=' + k); await p.waitForSelector('.ssg-body-cell'); await p.waitForTimeout(500);
    const i = await p.evaluate(() => [...document.querySelectorAll('input')].map((x) => [x.getAttribute('aria-label'), x.value]));
    let e = ''; try { const r = await p.evaluate((k) => { const g = window.grid; g.applyState({ filters: { columnFilters: { [k]: { kind: 'text', value: 'D1' } } } }); return null; }, k); } catch (x) { e = String(x).slice(0, 200); } await p.waitForTimeout(500);
    console.log(k, JSON.stringify(i), e, await p.evaluate(() => [document.querySelectorAll('.ssg-body-row[data-pane=center]').length, JSON.stringify(window.grid?.getState?.().filters), window.grid?.getRowCounts?.()]), [...new Set(c)]); }
  await b.close();
})();