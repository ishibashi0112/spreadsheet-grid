import { launch } from './run.mjs';
export const SB = process.env.V3S_BASE ?? 'http://127.0.0.1:5344/';
export async function sscenes(list) {
  const { browser, context } = await launch(); const only = process.argv[2];
  for (const [name, cfg, fn] of list) {
    if (only && !name.includes(only)) continue;
    const page = await context.newPage();
    try {
      await page.goto(`${SB}?cfg=${encodeURIComponent(JSON.stringify(cfg))}`); await page.waitForFunction(() => window.__ready && window.__s.grid() && document.querySelector('.ssg-body-row[data-row-key="1"] .ssg-body-cell[data-ssg-col-key="name"]'), null, { timeout: 15000 }); await page.waitForTimeout(120);
      const h = { page, k: page.keyboard, m: page.mouse, ev: (f, a) => page.evaluate(f, a), wait: (n = 60) => page.waitForTimeout(n),
        cell: (k, c) => page.evaluate(([k, c]) => { const e = document.querySelector(`.ssg-body-row[data-row-key="${k}"] .ssg-body-cell[data-ssg-col-key="${c}"]`); if (!e) return null; const b = e.getBoundingClientRect(); return { x: b.left + b.width / 2, y: b.top + 14, text: e.textContent }; }, [k, c]),
        click: async (k, c, o) => { const p = await h.cell(k, c); if (!p) throw new Error(`no cell ${k}/${c}`); await page.mouse.click(p.x, p.y, o); await h.wait(40); },
        dbl: async (k, c) => { const p = await h.cell(k, c); if (!p) throw new Error(`no cell ${k}/${c}`); await page.mouse.dblclick(p.x, p.y); await h.wait(60); },
        hold: (g, p) => page.evaluate(([g, p]) => { window.__s.hold = { get: g, put: p }; }, [g, p]), rel: (k, ok = true, i = -1) => page.evaluate(([k, ok, i]) => window.__s.release(k, ok, i), [k, ok, i]), pend: () => page.evaluate(() => window.__s.pend.map((p) => p.kind).join(',')),
        db: (...ks) => page.evaluate((ks) => ks.map((k) => { const r = window.__s.db.find((x) => x.id === k); return r ? `${k}:${r.name}/${r.qty}/${r.price}/${r.kind}` : `${k}:×`; }).join(' '), ks), snap: () => page.evaluate(() => { const s = window.__s.snap(); return { ...s, n: JSON.stringify(s.n) }; }),
        view: (...ks) => page.evaluate((ks) => { const v = window.__s.view(); return ks.map((k) => (v[k] ? `${k}:${v[k].name}/${v[k].qty}/${v[k].price}/${v[k].kind}` : `${k}:×`)).join(' '); }, ks), log: () => page.evaluate(() => window.__s.log.splice(0)), events: () => page.evaluate(() => window.__s.events.splice(0)), errs: () => page.evaluate(() => window.__errors.splice(0)),
        paste: (t) => page.evaluate((t) => { const dt = new DataTransfer(); dt.setData('text/plain', t); (document.activeElement ?? document.body).dispatchEvent(new ClipboardEvent('paste', { clipboardData: dt, bubbles: true, cancelable: true })); }, t),
        // 全部流し終えて、画面 = サーバーかを見る
        settle: async () => { await page.evaluate(() => { window.__s.hold = { get: false, put: false }; window.__s.delay = 0; }); for (let i = 0; i < 30; i += 1) { const n = await page.evaluate(() => window.__s.release()); await h.wait(120); if (!n && i > 3) break; } await h.wait(400); return page.evaluate(() => { const v = window.__s.view(); const bad = []; for (const [k, c] of Object.entries(v)) { const r = window.__s.db.find((x) => String(x.id) === k); if (!r) { bad.push(`画面に ${k} が残る`); continue; } for (const f of ['name', 'qty', 'price', 'note', 'kind']) if (c[f] !== undefined && c[f] !== '<編集>' && String(c[f]).replace(/[✓✕]/g, '').replace(/,/g, '') !== String(r[f] ?? '')) bad.push(`${k}/${f} 画面「${c[f]}」サーバー「${r[f]}」`); } return bad; }); } };
      const out = await fn(h); const bad = await h.settle(); const e = await h.errs(); const ev = await h.events();
      console.log(`■ ${name}\n   ${out}${ev.length ? `\n   通知 ${ev.join(' | ')}` : ''}${bad.length ? `\n   !! ${bad.slice(0, 6).join(' / ')}` : ''}${e.length ? `\n   EX ${e.slice(0, 4).join(' | ')}` : ''}`);
    } catch (e) { console.log(`■ ${name}\n   XX ${e.message.split('\n')[0]}`); }
    await page.close();
  }
  await browser.close();
}