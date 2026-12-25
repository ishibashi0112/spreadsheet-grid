// 受注の API サーバー(遅延・失敗・順番の入れ替わり・切れる応答を起こせる)
import http from 'node:http';
const PORT = Number(process.env.PORT || 5421);
const N = Number(process.env.N || 200000);
let seed = 7; const rnd = () => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed / 0x7fffffff; };
const CUST = ['山田商事','鈴木物産','佐藤工業','田中電機','高橋製作所','伊藤商店','渡辺興業','中村流通'];
const ST = ['受注','出荷準備','出荷済','キャンセル'];
let rows, version, items, itemVer, log;
const mk = (i) => ({ id: 'O' + i, code: 'ORD-' + String(1000000 + i), customer: CUST[i * 7 % 8], status: ST[i * 5 % 4], qty: (i * 37) % 200 + 1, price: ((i * 7919) % 1000 + 1) * 100, orderedAt: `2026-${String(i % 12 + 1).padStart(2, '0')}-${String(i % 28 + 1).padStart(2, '0')}`, note: i % 3 ? '' : 'メモ' + i, rev: 0 });
const defaults = () => ({ delay: [5, 30], failEvery: 0, failRate: 0, cutEvery: 0, uDelay: [5, 60], uFailRate: 0, uFailAll: false, uRejectSome: false, uReturn: 'none', malformed: '', maxRows: 0, uNorm: false, down: false, iDelay: [5, 60], iFailRate: 0, iNorm: false });
let ctl = defaults(); let nReq = 0; let stats;
const reset = (n = N, m = 300) => { rows = Array.from({ length: n }, (_, i) => mk(i)); version = 0; items = Array.from({ length: m }, (_, i) => ({ id: 'I' + i, name: '品' + i, qty: i % 50, price: 100 + i, memo: '', rev: 0 })); itemVer = 0; log = []; ctl = defaults(); nReq = 0; stats = { rows: 0, updates: 0, aborted: 0, byRange: {} }; cache.clear(); };
const cache = new Map();
reset();
const blank = (v) => v === null || v === undefined || String(v).trim() === '';
const num = (v, p) => { if (p.mode === 'blank' || p.mode === 'notBlank') return blank(v) === (p.mode === 'blank'); if (blank(v)) return false; const n = Number(v); if (!Number.isFinite(n)) return false; if (p.mode === 'comparison') return { '>': n > p.value, '>=': n >= p.value, '<': n < p.value, '<=': n <= p.value, '=': n === p.value, '!=': n !== p.value }[p.operator]; return n >= p.min && n <= p.max; };
const txt = (v, c) => { if (c.mode === 'blank' || c.mode === 'notBlank') return blank(v) === (c.mode === 'blank'); const s = String(v ?? '').toLowerCase(), q = c.value.trim().toLowerCase(); return c.mode === 'equals' ? s === q : c.mode === 'startsWith' ? s.startsWith(q) : c.mode === 'endsWith' ? s.endsWith(q) : s.includes(q); };
const dat = (v, c) => { if (c.mode === 'blank' || c.mode === 'notBlank') return blank(v) === (c.mode === 'blank'); return c.mode === 'range' ? v >= c.from && v <= c.to : c.mode === 'onOrAfter' ? v >= c.value : c.mode === 'onOrBefore' ? v <= c.value : c.mode === 'equals' ? v === c.value : v !== c.value; };
const cond = (a, s, f) => a == null ? true : !s ? f(a) : s.join === 'or' ? f(a) || f(s.condition) : f(a) && f(s.condition);
const set = (k, s) => !s ? true : s.mode === 'exclude' ? !s.values.includes(k) : s.values.includes(k);
const mf = (v, f) => { const k = String(v ?? ''); switch (f.kind) { case 'text': case 'date': return cond(f.mode === 'blank' || f.mode === 'notBlank' ? { mode: f.mode } : { mode: f.mode ?? 'contains', value: f.value }, f.second, (c) => txt(v, c)); case 'select': return k === f.value; case 'set': return set(k, f); case 'number': return f.parsed ? cond(f.parsed, f.second, (c) => num(v, c)) : k.includes(f.raw); case 'numberSet': return cond(f.condition, f.second, (c) => num(v, c)) && set(k, f.set); case 'dateSet': return cond(f.condition, f.second, (c) => dat(v, c)) && set(k, f.set); case 'textSet': return cond(f.condition, f.second, (c) => txt(v, c)) && set(k, f.set); } return true; };
const adv = (r, g) => g.items.length === 0 ? true : g.join === 'or' ? g.items.some((x) => ai(r, x)) : g.items.every((x) => ai(r, x));
const ai = (r, x) => x.items ? adv(r, x) : mf(r[x.columnKey], x.filter) !== !!x.not;
export const view = (q = {}) => { const key = version + '|' + rows.length + '|' + JSON.stringify(q); if (cache.has(key)) return cache.get(key); let out = rows; const g = q.globalText?.trim().toLowerCase(); if (g) out = out.filter((r) => ['id', 'code', 'customer', 'status', 'note', 'qty', 'price', 'orderedAt'].some((k) => String(r[k]).toLowerCase().includes(g))); for (const [k, f] of Object.entries(q.columnFilters ?? {})) out = out.filter((r) => mf(r[k], f)); if (q.advancedFilter) out = out.filter((r) => adv(r, q.advancedFilter)); if (q.sort?.length) out = [...out].sort((a, b) => { for (const s of q.sort) { const x = a[s.columnKey], y = b[s.columnKey]; const c = x < y ? -1 : x > y ? 1 : 0; if (c) return s.direction === 'desc' ? -c : c; } return 0; }); if (cache.size > 20) cache.clear(); cache.set(key, out); return out; };
const wait = ([a, b]) => new Promise((r) => setTimeout(r, a + Math.random() * (b - a)));
const sse = new Set(); const push = (o) => { for (const s of sse) s.write(`data: ${JSON.stringify(o)}\n\n`); };
const body = (req) => new Promise((r) => { let s = ''; req.on('data', (d) => (s += d)); req.on('end', () => r(s ? JSON.parse(s) : {})); });
http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://x'); const p = url.pathname;
  const json = (o, code = 200) => { if (res.destroyed) return; res.writeHead(code, { 'content-type': 'application/json' }); res.end(JSON.stringify(o)); };
  try {
    if (p === '/api/ctl') { const b = await body(req); Object.assign(ctl, b); return json(ctl); }
    if (p === '/api/reset') { const b = await body(req); reset(b.n ?? N, b.m ?? 300); return json({ ok: 1 }); }
    if (p === '/api/stats') return json({ ...stats, log, ctl });
    if (p === '/api/truth') { const b = await body(req); const v = view(b.query); return json({ total: v.length, rows: v.slice(b.start, b.end) }); }
    if (p === '/api/byid') { const b = await body(req); const m = new Map(rows.map((r) => [r.id, r])); return json(b.ids.map((i) => m.get(i) ?? null)); }
    if (p === '/api/mutate') { // 他の人の変更(遅延なし)
      const b = await body(req); const m = new Map(rows.map((r) => [r.id, r])); for (const e of b.set ?? []) Object.assign(m.get(e.id) ?? {}, e.values); if (b.remove) { const s = new Set(b.remove); rows = rows.filter((r) => !s.has(r.id)); } if (b.add) rows = [...rows.slice(0, b.at ?? rows.length), ...b.add.map((x, i) => ({ ...mk(900000 + i), ...x })), ...rows.slice(b.at ?? rows.length)]; if (b.truncate !== undefined) rows = rows.slice(0, b.truncate); version++; return json({ n: rows.length }); }
    if (ctl.down && !p.startsWith('/api/items/truth')) { res.destroy(); return; }
    if (p === '/api/rows') {
      const b = await body(req); const id = ++nReq; const c = { ...ctl }; stats.rows++; const rk = b.startIndex + '-' + b.endIndex; stats.byRange[rk] = (stats.byRange[rk] ?? 0) + 1;
      res.on('close', () => { if (!res.writableFinished) stats.aborted++; });
      await wait(c.delay);
      if ((c.failEvery && id % c.failEvery === 0) || Math.random() < c.failRate) return json({ error: 'x' }, 500);
      const v = view(b.query); let out = v.slice(b.startIndex, b.endIndex); let total = v.length;
      if (c.maxRows) out = out.slice(0, c.maxRows);
      switch (c.malformed) { case 'nan': return json({ rows: out, totalRowCount: null }); case 'nocount': return json({ rows: out }); case 'str': total = String(total); break; case 'neg': total = -5; break; case 'frac': total = total + 0.5; break; case 'huge': total = 1e12; break; case 'short': out = out.slice(0, Math.floor(out.length / 2)); break; case 'long': out = v.slice(b.startIndex, b.endIndex + 50); break; case 'dup': out = out.map((r, i) => out[i - (i % 2)]); break; case 'nullrow': out = out.map((r, i) => (i % 5 === 2 ? null : r)); break; case 'norows': return json({ totalRowCount: total }); case 'nul': return json(null); case 'zero': total = 0; break; case 'small': total = 10; break; case 'flip': total = nReq % 2 ? total : Math.floor(total / 2); break; }
      if (c.cutEvery && id % c.cutEvery === 0) { const s = JSON.stringify({ rows: out, totalRowCount: total }); res.writeHead(200, { 'content-type': 'application/json', 'content-length': s.length * 4 }); res.write(s.slice(0, 200)); setTimeout(() => res.destroy(), 5); return; }
      return json({ rows: out, totalRowCount: total });
    }
    if (p === '/api/update') {
      const b = await body(req); const c = { ...ctl }; stats.updates++; await wait(c.uDelay);
      if (c.uFailAll || Math.random() < c.uFailRate) { log.push({ t: Date.now(), fail: 1, updates: b.updates }); return json({ error: 'save' }, 500); }
      const m = new Map(rows.map((r, i) => [r.id, i])); const out = [];
      for (const u of b.updates) { const i = m.get(u.rowKey); if (i === undefined) { out.push(u.row); continue; } const n = { ...rows[i], rev: rows[i].rev + 1 }; for (const ch of u.changes) n[ch.columnKey] = c.uNorm && typeof ch.newValue === 'string' ? ch.newValue.trim().toUpperCase() : ch.newValue; rows[i] = n; out.push(n); }
      rows = [...rows]; version++; log.push({ t: Date.now(), updates: b.updates.map((u) => ({ rowKey: u.rowKey, rowIndex: u.rowIndex, changes: u.changes })) });
      await wait(c.uDelay);
      return json(c.uReturn === 'none' ? {} : c.uReturn === 'short' ? { rows: out.slice(0, -1) } : c.uReturn === 'null' ? { rows: out.map(() => null) } : c.uReturn === 'rev' ? { rows: [...out].reverse() } : { rows: out });
    }
    if (p === '/api/customers') { await wait(ctl.delay); const q = (url.searchParams.get('q') ?? '').toLowerCase(); return json(CUST.filter((c) => c.includes(q)).map((c) => ({ value: c, label: c }))); }
    if (p === '/api/items/truth') return json({ items, itemVer });
    if (p === '/api/items') { const snap = JSON.stringify({ items, itemVer }); await wait(ctl.iDelay); if (Math.random() < ctl.iFailRate) return json({}, 500); res.writeHead(200, { 'content-type': 'application/json' }); return res.end(snap); }
    if (p === '/api/items/save') { const b = await body(req); await wait(ctl.iDelay); if (Math.random() < ctl.iFailRate) return json({}, 500); const del = new Set(b.delete ?? []); let next = items.filter((r) => !del.has(r.id)); const up = new Map((b.update ?? []).map((u) => [u.id, u.values])); next = next.map((r) => (up.has(r.id) ? { ...r, ...norm(up.get(r.id)), rev: r.rev + 1 } : r)); const have = new Set(next.map((r) => r.id)); for (const r of b.insert ?? []) if (have.has(r.id)) next = next.map((x) => (x.id === r.id ? { ...x, ...norm(r) } : x)); else next.push({ ...norm(r), rev: 1 }); items = next; itemVer++; const ids = new Set([...up.keys(), ...(b.insert ?? []).map((r) => r.id)]); const ret = items.filter((r) => ids.has(r.id)); const full = JSON.stringify({ saved: ret, itemVer }); await wait(ctl.iDelay); res.writeHead(200, { 'content-type': 'application/json' }); return res.end(full); }
    if (p === '/api/items/mutate') { const b = await body(req); items = items.map((r) => (b.set?.[r.id] ? { ...r, ...b.set[r.id], rev: r.rev + 1 } : r)); if (b.remove) items = items.filter((r) => !b.remove.includes(r.id)); itemVer++; const ch = Object.keys(b.set ?? {}); push({ itemVer, rows: items.filter((r) => ch.includes(r.id)), removed: b.remove ?? [] }); return json({ itemVer }); }
    if (p === '/api/stream') { res.writeHead(200, { 'content-type': 'text/event-stream' }); res.write(':ok\n\n'); sse.add(res); req.on('close', () => sse.delete(res)); return; }
    if (process.env.DIST && !p.startsWith('/api')) { const fs = await import('node:fs'); let f = process.env.DIST + p; if (!fs.existsSync(f) || fs.statSync(f).isDirectory()) f = process.env.DIST + '/index.html'; res.writeHead(200, { 'content-type': f.endsWith('.js') ? 'text/javascript' : f.endsWith('.css') ? 'text/css' : 'text/html' }); return res.end(fs.readFileSync(f)); }
    json({ e: 'nf' }, 404);
  } catch (e) { json({ e: String(e) }, 500); }
}).listen(PORT, () => console.log('api', PORT));
function norm(v) { if (!ctl.iNorm) return v; const o = { ...v }; if (typeof o.name === 'string') o.name = o.name.trim(); if (typeof o.memo === 'string') o.memo = o.memo.toUpperCase(); return o; }