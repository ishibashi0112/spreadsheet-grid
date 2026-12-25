// 決めた場面を次々に流す小さな台(1 場面 = 1 ページ)。
import { launch, BASE, doOp } from './run.mjs';
export async function scenes(list) {
  const { browser, context } = await launch(); const only = process.argv[2];
  for (const [name, cfg, fn] of list) {
    if (only && !name.includes(only)) continue;
    const page = await context.newPage(); const errs = []; page.on('pageerror', (e) => errs.push(e.message.slice(0, 200)));
    try {
      await page.goto(`${BASE}?cfg=${encodeURIComponent(JSON.stringify(cfg))}`);
      await page.waitForFunction(() => window.__ready === true && window.__v3.grid(), null, { timeout: 20000 }); await page.waitForTimeout(150);
      const h = {
        page, k: page.keyboard, m: page.mouse, ev: (f, a) => page.evaluate(f, a), op: (o) => doOp(page, o), wait: (ms = 60) => page.waitForTimeout(ms),
        cell: async (k, c) => page.evaluate(([k, c]) => { const e = document.querySelector(`.ssg-body-row[data-row-key="${k}"] .ssg-body-cell[data-ssg-col-key="${c}"]`); if (!e) return null; const b = e.getBoundingClientRect(); return { x: b.left + b.width / 2, y: b.top + Math.min(16, b.height / 2), text: e.textContent }; }, [k, c]),
        click: async (k, c, o) => { const p = await h.cell(k, c); if (!p) throw new Error(`no cell ${k}/${c}`); await page.mouse.click(p.x, p.y, o); await h.wait(40); },
        dbl: async (k, c) => { const p = await h.cell(k, c); await page.mouse.dblclick(p.x, p.y); await h.wait(40); },
        row: (k) => page.evaluate((k) => window.__v3.rows().find((r) => String(r.id) === String(k)), k),
        ids: () => page.evaluate(() => { const g = window.__v3.grid(); const o = []; for (let i = 0; i < 40; i += 1) { const k = g.getRowKey(i); if (k !== null) o.push(k); } return o.join(','); }),
        rows: () => page.evaluate(() => window.__v3.rows().map((r) => r.id).join(',')),
        paste: (t) => doOp(page, { op: 'paste', text: t }), snap: () => page.evaluate(() => { const s = window.__v3.snapshot(); return { edit: s.edit, active: s.active, sel: s.sel.length > 8 ? s.sel.length : s.sel.join(' ') }; }),
        check: () => page.evaluate(() => window.__v3.check()), evs: () => page.evaluate(() => window.__v3.takeEvents()),
      };
      const out = await fn(h);
      await h.wait(60);
      const bad = await h.check(); const e2 = await page.evaluate(() => window.__errors.splice(0));
      console.log(`■ ${name}\n   ${typeof out === 'string' ? out : JSON.stringify(out)}${bad.length ? `\n   !! ${bad.join(' / ')}` : ''}${errs.length || e2.length ? `\n   EX ${[...errs, ...e2.map((x) => x.slice(0, 250))].join(' | ')}` : ''}`);
    } catch (e) { console.log(`■ ${name}\n   XX ${e.message.split('\n')[0]} ${errs.join(' | ')}`); }
    await page.close();
  }
  await browser.close();
}