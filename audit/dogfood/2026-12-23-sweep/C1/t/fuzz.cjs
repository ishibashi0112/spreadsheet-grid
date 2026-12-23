const { open } = require('./lib.cjs');
const seed0 = Number(process.argv[2] ?? 1), STEPS = Number(process.argv[3] ?? 200);
let s = seed0 * 2654435761 >>> 0; const rnd = () => { s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; };
const ri = (n) => Math.floor(rnd() * n), pick = (a) => a[ri(a.length)];
const PE = { 田中: 'p1', 佐藤: 'p2', 青木: 'p3', 伊藤: 'p4', 渡辺: 'p5' };
const ST = { lead: '引合', quote: '見積', won: '受注', lost: '失注', '': '' };
const TG = { urgent: '急ぎ', new: '新規', repeat: 'リピート', export: '輸出' };
const yen = (v) => (v == null ? '' : `¥${v.toLocaleString('ja-JP')}`);
const EDIT = ['title', 'status', 'owner', 'customer', 'partner', 'tags', 'qty', 'price', 'score', 'due', 'visitAt', 'done'];
const cmp = { owner: (r) => r.owner?.id ?? '', customer: (r) => r.customer?.name ?? '', partner: (r) => (r.partner === null ? 'null' : r.partner?.id ?? 'x' + r.partner), tags: (r) => (r.tags ?? []).join() };
const val = (r, c) => { const v = cmp[c] ? cmp[c](r) : r[c]; return v ?? ''; };
(async () => {
  const g = await open(); const { page } = g;
  await page.locator('label', { hasText: '確認' }).first().click();
  await page.evaluate(() => { const ev = window.__app.events; window.__ev = ev; });
  let base = await g.rows(); let H = [JSON.stringify(base)]; let p = 0; const trace = []; const bad = [];
  let view = { title: null, status: null, qty: null, sort: null };
  const evn = () => page.evaluate(() => window.__app.events.filter((e) => e.type === 'rows').length);
  const newEv = (from) => page.evaluate((from) => window.__app.events.filter((e) => e.type === 'rows').slice(from).map((e) => JSON.stringify(e.data)), from);
  const expectedView = (rows) => {
    let v = rows.filter((r) => (!view.title || String(r.title ?? '').includes(view.title)) && (!view.status || view.status.includes(r.status)) && (view.qty == null || (r.qty !== null && r.qty > view.qty)));
    if (view.sort) { const { k, d } = view.sort; v = v.map((r, i) => [r, i]).sort((a, b) => { const x = a[0][k], y = b[0][k]; if (x == null || y == null) return x == null && y == null ? a[1] - b[1] : x == null ? 1 : -1; return x === y ? a[1] - b[1] : (x < y ? -1 : 1) * (d === 'asc' ? 1 : -1); }).map((x) => x[0]); }
    return v.map((r) => r.id);
  };
  const report = (what, info) => { bad.push(what); console.log('NG', `seed ${seed0} step ${trace.length}`, what, JSON.stringify(info)?.slice(0, 900)); console.log('   直前:', trace.slice(-5).join(' ▸ ')); };
  const check = async () => {
    const rows = await g.rows();
    // 形
    const shp = rows.find((r) => !((r.owner === null || r.owner?.team) && (r.customer === null || r.customer?.rank) && (r.partner === null || r.partner === '' || r.partner?.id) && Array.isArray(r.tags) && r.tags.every((t) => TG[t]) && (r.qty === null || typeof r.qty === 'number') && (r.price === null || typeof r.price === 'number') && r.status in ST && typeof r.done === 'boolean' && (r.due === null || /^\d{4}-\d\d-\d\d$/.test(r.due))));
    if (shp) report('形', shp);
    if (new Set(rows.map((r) => r.id)).size !== rows.length) report('id の重複', rows.map((r) => r.id).slice(-5));
    // 履歴の先頭と今の rows
    if (JSON.stringify(rows) !== H[p]) { const a = JSON.parse(H[p]); report('rows と履歴の期待', { lenA: a.length, lenB: rows.length, d: rows.filter((r, i) => JSON.stringify(r) !== JSON.stringify(a[i])).slice(0, 2), e: a.filter((r, i) => JSON.stringify(r) !== JSON.stringify(rows[i])).slice(0, 2) }); H[p] = JSON.stringify(rows); }
    // 変更の追跡
    const ch = await g.changes(); const bm = new Map(base.map((r) => [r.id, r])), rm = new Map(rows.map((r) => [r.id, r]));
    const add = rows.filter((r) => !bm.has(r.id)).map((r) => r.id).sort(), del = base.filter((r) => !rm.has(r.id)).map((r) => r.id).sort();
    const mod = {}; for (const r of rows) { const b = bm.get(r.id); if (!b) continue; const c = [...EDIT, 'approved'].filter((k) => String(val(r, k)) !== String(val(b, k))); if (c.length) mod[r.id] = c.sort().join(); }
    const got = Object.fromEntries(ch.rows.map((r) => [r.rowKey, [...r.columnKeys].sort().join()]));
    const srt = (o) => JSON.stringify(Object.entries(o).sort((a, b) => (a[0] < b[0] ? -1 : 1)));
    if (JSON.stringify(ch.added.map((a) => a.rowKey).sort()) !== JSON.stringify(add) || JSON.stringify(ch.removed.map((a) => a.rowKey).sort()) !== JSON.stringify(del)) report('getChanges 足す/消す', { got: [ch.added.map((a) => a.rowKey), ch.removed.map((a) => a.rowKey)], exp: [add, del] });
    if (srt(mod) !== srt(got)) report('getChanges 変更', { got: Object.entries(got).filter(([k, v]) => mod[k] !== v).slice(0, 5), exp: Object.entries(mod).filter(([k, v]) => got[k] !== v).slice(0, 5) });
    // 並びと件数
    const ev = expectedView(rows); const ex = await page.evaluate(() => { const d = window.__app.grid.current.getExportData({ scope: 'view', includeRowKeys: true }); return d.rowKeys; });
    if (JSON.stringify(ev) !== JSON.stringify(ex)) report('見える行', { view, len: [ev.length, ex.length], first: ev.findIndex((k, i) => k !== ex[i]) });
    // DOM
    const dom = await page.evaluate(() => [...document.querySelectorAll('.ssg-body-row[data-row-key]')].filter((r) => !r.hasAttribute('data-ssg-new-row')).flatMap((r) => [...r.querySelectorAll('[data-ssg-col-key]')].map((c) => [r.dataset.rowKey, c.dataset.ssgColKey, c.innerText.trim(), !!c.querySelector('input')])));
    for (const [id, c, text, ed] of dom) {
      if (ed) continue; const r = rm.get(id); if (!r) { report('消えた行が画面に', id); break; }
      const want = { id: r.id, title: String(r.title ?? '').trim(), status: ST[r.status], owner: r.owner?.name ?? '', customer: r.customer?.name ?? '', rank: r.customer?.rank ?? '', partner: r.partner?.name ?? '', tags: r.tags.map((t) => TG[t]).join(''), qty: r.qty == null ? '' : String(r.qty), price: yen(r.price), amount: yen((r.qty ?? 0) * (r.price ?? 0)), score: r.score == null ? '' : String(r.score), due: r.due ?? '', visitAt: (r.visitAt ?? '').replace('T', ' '), approved: r.approved ? '✔ 承認済' : '未承認' }[c];
      if (want !== undefined && text.replace(/\n/g, '') !== want) { report('画面の文字', { id, c, text, want }); break; }
    }
    // 合計
    const tot = await page.evaluate(() => document.querySelector('.ssg-total-row [data-ssg-col-key="qty"], .ssg-total-cell[data-ssg-col-key="qty"]')?.innerText); const w = rows.filter((r) => ev.includes(r.id) && typeof r.qty === 'number'); 
    if (tot !== undefined) { const wt = w.length ? w.reduce((a, r) => a + r.qty, 0).toLocaleString('en-US') : ''; if (tot.trim() !== wt) report('合計', { tot, wt }); }
  };
  const vis = async () => { const q = await page.evaluate(() => { const h = window.__app.grid.current; const i = h.getPageInfo?.(); const keys = h.getExportData({ scope: 'page', includeRowKeys: true }).rowKeys; return keys; }); return q; };
  const gf = g.focus, gr = g.range; const has = (c) => page.evaluate((c) => window.__app.grid.current.getColIndex(c) >= 0, c); class Hid extends Error {}
  g.focus = async (id, c) => { if (!(await has(c))) throw new Hid('隠れた列'); return gf(id, c); }; g.range = async (a, b, c, d) => { if (!(await has(b)) || !(await has(d))) throw new Hid('隠れた列'); return gr(a, b, c, d); };
  const type = async (t) => { await page.keyboard.press('F2'); await g.wait(40); await page.keyboard.press('Control+a'); await page.keyboard.insertText(t); await g.wait(120); };
  const ops = {
    text: async () => { const k = await vis(); if (!k.length) return; const id = pick(k); const c = pick(['title', 'qty', 'price', 'score', 'customer']); await g.focus(id, c); const t = { title: () => pick(['改 ', '保守 ', '帳票 ']) + ri(99), qty: () => String(ri(99)), price: () => String(ri(40) * 500), score: () => String(ri(100)), customer: () => pick(['北海商事', '湾岸物流', '無い会社']) }[c](); await type(t); await g.key(pick(['Enter', 'Tab'])); await g.key('Escape'); return `${id}.${c}=${t}`; },
    owner: async () => { const k = await vis(); if (!k.length) return; const id = pick(k); await g.focus(id, 'owner'); const t = pick(Object.keys(PE)); await type(t); await g.key('Enter'); await g.key('Escape'); return `${id}.owner=${t}`; },
    status: async () => { const k = await vis(); if (!k.length) return; const id = pick(k); await g.focus(id, 'status'); await g.key('F2'); await g.wait(60); await g.key(pick(['ArrowDown', 'ArrowUp']), 1 + ri(2)); await g.key('Enter'); return `${id}.status`; },
    tags: async () => { const k = await vis(); if (!k.length) return; const id = pick(k); await g.focus(id, 'tags'); await g.key('F2'); await g.wait(120); await page.locator('.my-option', { hasText: pick(Object.values(TG)) }).first().click({ timeout: 3000 }); await g.key('Enter'); return `${id}.tags`; },
    due: async () => { const k = await vis(); if (!k.length) return; const id = pick(k); await g.focus(id, 'due'); await g.key('F2'); await g.wait(200); await page.locator('.my-cal .grid-cols-7 button').nth(ri(42)).click({ timeout: 3000 }); await g.wait(80); return `${id}.due`; },
    done: async () => { const k = await vis(); if (!k.length) return; const id = pick(k); await g.focus(id, 'done'); await g.key('Space'); return `${id}.done`; },
    copy: async () => { const k = await vis(); if (k.length < 3) return; const c1 = pick(['title', 'status', 'owner', 'tags', 'qty', 'due']); const c2 = { title: 'customer', status: 'rank', owner: 'customer', tags: 'price', qty: 'score', due: 'done' }[c1]; const a = ri(k.length - 1), b = Math.min(k.length - 1, a + ri(3)); await g.range(k[a], c1, k[b], c2); const cut = rnd() < 0.4; await g.clip('SENTINEL'); await g.key(cut ? 'Control+x' : 'Control+c'); for (let q = 0; q < 40 && (await g.readClip()) === 'SENTINEL'; q++) await g.wait(50); const t = pick(k); await g.focus(t, c1); await g.key('Control+v'); await g.wait(120); await g.key('Escape'); return `${cut ? 'cut' : 'copy'} ${k[a]}..${k[b]} ${c1}:${c2}→${t}`; },
    fill: async () => { const k = await vis(); if (k.length < 3) return; const a = ri(k.length - 1), b = Math.min(k.length - 1, a + 1 + ri(3)); const c = pick([['owner', 'customer'], ['status', 'status'], ['tags', 'qty'], ['due', 'visitAt'], ['partner', 'partner']]); await g.range(k[a], c[0], k[b], c[1]); const key = pick(['Control+d', 'Delete']); await g.key(key); return `${key} ${k[a]}..${k[b]} ${c}`; },
    handle: async () => { const k = await vis(); if (k.length < 4) return; const a = ri(Math.min(4, k.length - 3)); const c = pick(['owner', 'qty', 'customer', 'due']); await page.evaluate(() => 0); await g.range(k[a], c, k[a + 1], c); const h = await page.locator('.ssg-fill-handle').first().boundingBox({ timeout: 2000 }).catch(() => null); const t = await g.cell(k[a + 3] ?? k.at(-1), c).boundingBox({ timeout: 2000 }).catch(() => null); if (!h || !t) return; await page.mouse.move(h.x + h.width / 2, h.y + h.height / 2); await page.mouse.down(); await page.mouse.move(t.x + 20, t.y + 12, { steps: 6 }); await page.mouse.up(); await g.wait(120); await g.key('Escape'); return `handle ${k[a]} ${c}`; },
    ctx: async () => { const k = await vis(); if (!k.length) return; const id = pick(k); await g.focus(id, 'title'); await g.cell(id, 'title').click({ button: 'right', timeout: 3000 }); await g.wait(80); const t = pick(['下に行を挿入', '上に行を挿入', '行を削除', '内容を消す', 'この行の変更を取り消す']); const m = page.locator('[role=menuitem]', { hasText: t }).first(); if (await m.count() && await m.isEnabled()) await m.click(); else await g.key('Escape'); await g.wait(100); return `ctx ${id} ${t}`; },
    newRow: async () => { await page.evaluate(() => window.__app.grid.current.focusNewRow()); await g.wait(120); await type('新 ' + ri(100)); await g.key('Tab'); await g.key('Tab'); await type(pick(Object.keys(PE))); const how = pick(['Enter', 'outside', 'commit']); if (how === 'outside') await page.locator('.outside').click(); else if (how === 'Enter') await g.key('Enter'); else { await g.key('Tab'); await page.evaluate(() => window.__app.grid.current.commitNewRow()); } await g.wait(120); return `newRow ${how}`; },
    aiAdd: async () => { const r = await g.tool('add_rows', { rows: Array.from({ length: 1 + ri(3) }, (_, i) => ({ cells: [{ column: 'title', value: 'AI ' + ri(99) }, { column: 'owner', value: pick(Object.keys(PE)) }, { column: 'qty', value: ri(50) }, { column: 'customer', value: pick(['高原食品', '無い']) }] })), before: null, after: null }); await g.wait(100); return `aiAdd ${JSON.stringify(r).slice(0, 60)}`; },
    aiDel: async () => { const k = await vis(); if (!k.length) return; const ks = [...new Set([pick(k), pick(k)])]; const r = await g.tool('delete_rows', { rowKeys: ks }); await g.wait(100); return `aiDel ${ks} ${r.ok}`; },
    aiSet: async () => { const k = await vis(); if (!k.length) return; const e = Array.from({ length: 1 + ri(4) }, () => { const c = pick(['title', 'owner', 'customer', 'status', 'tags', 'qty', 'visitAt', 'partner']); return { rowKey: pick(k), column: c, value: { title: 'AI 書 ' + ri(99), owner: pick(Object.keys(PE)), customer: pick(['山手電機', '無い']), status: pick(['受注', '失注', '謎']), tags: [pick(Object.values(TG))], qty: ri(99), visitAt: '2027-02-03 10:15', partner: null }[c] }; }).filter((x) => x.value !== null); if (!e.length) return; const r = await g.tool('set_cells', { edits: e }); await g.wait(100); return `aiSet ${e.map((x) => x.rowKey + '.' + x.column)} ${r.written}`; },
    aiRevert: async () => { const c = await g.changes(); if (c.removed.length) return 'aiRevert 見送り'; const ks = [...c.rows.map((r) => r.rowKey), ...c.added.map((r) => r.rowKey), ...c.removed.map((r) => r.rowKey)]; const all = rnd() < 0.3; const r = await g.tool('revert_changes', { rowKeys: all ? null : ks.length ? [pick(ks)] : ['D-0001'] }); await g.wait(100); return `aiRevert ${all} ${JSON.stringify(r).slice(0, 90)}`; },
    aiAct: async () => { const k = await vis(); if (!k.length) return; const r = await g.tool(pick(['raise']), { rowKeys: [pick(k)], input: { points: 5 } }); await g.wait(80); return `aiRaise ${JSON.stringify(r).slice(0, 80)}`; },
    aiApprove: async () => { const rows = await g.rows(); const k = await vis(); const t = rows.find((r) => r.status === 'quote' && k.includes(r.id)); if (!t) return; const pr = g.tool('approve', { rowKeys: [t.id] }); await pr; await g.wait(80); return `approve ${t.id}`; },
    replace: async () => { await page.evaluate(() => window.__app.grid.current.focus()); await g.key('Control+h'); await g.wait(150); await page.locator('.my-find input').first().click({ timeout: 3000 }); await page.keyboard.press('Control+a'); const a = pick(['改', 'AI', '青木', '保守']); const b = a === '青木' ? '伊藤' : a + pick(['', 'x']); await page.keyboard.insertText(a); await g.wait(350); await page.locator('.my-find input').nth(1).click({ timeout: 3000 }); await page.keyboard.press('Control+a'); await page.keyboard.insertText(b); await page.locator('.my-find button', { hasText: 'すべて置換' }).click(); await g.wait(350); await g.key('Escape'); return `replace ${a}→${b}`; },
    undo: null, redo: null,
    view: async () => { const w = ri(5); if (w === 0) view = { title: null, status: null, qty: null, sort: null }; if (w === 1) view.title = pick(['保守', '帳票', 'AI', null, '在庫']); if (w === 2) view.status = pick([['won', 'quote'], ['lead', 'won', 'lost'], null]); if (w === 3) view.qty = pick([20, 40, null]); if (w === 4) view.sort = pick([{ k: 'qty', d: 'asc' }, { k: 'price', d: 'desc' }, { k: 'score', d: 'asc' }, null]);
      await page.evaluate((v) => { const cf = {}; if (v.title) cf.title = { kind: 'textSet', condition: { value: v.title }, set: null }; window.__v = v; }, view);
      const r = await g.tool('set_view', window_setview(view)); await g.wait(400); return `view ${JSON.stringify(view)} ${r.ok ? '' : JSON.stringify(r)}`; },
    page: async () => { const b = page.locator('.ssg-pager button:not([disabled])'); const n = await b.count(); if (!n) return 'page なし'; await b.nth(ri(n)).click(); await g.wait(100); return 'page'; },
    save: async () => { const btn = page.locator('button', { hasText: /^保存/ }); if (!(await btn.isEnabled())) return; await btn.click(); await g.wait(450); base = await g.rows(); return 'save'; },
    multi: async () => { const k = await vis(); if (k.length < 5) return; const c = pick(['title', 'qty', 'status', 'due']); await g.focus(k[1], c); await g.cell(k[1], c).click({ timeout: 3000 }); await g.cell(k[3], c).click({ modifiers: ['Control'], timeout: 3000 }); const w = pick(['Delete', 'paste']); if (w === 'Delete') await g.key('Delete'); else { await g.clip(c === 'qty' ? '7' : c === 'due' ? '2027/3/4' : c === 'status' ? '受注' : 'M'); await g.key('Control+v'); await g.wait(120); await g.key('Escape'); } return `multi ${w} ${k[1]},${k[3]} ${c}`; },
    group: async () => { const cl = await page.evaluate(() => window.__app.grid.current.getState().closedColumnGroups ?? []); await page.evaluate(() => { const b = [...document.querySelectorAll('.ssg-col-group-cell button')]; if (b.length) b[Math.floor(b.length / 2)].click(); }); await g.wait(120); return `group ${cl}`; },
    outside: async () => { await page.locator('.outside').click(); return 'outside'; },
  };
  const window_setview = (v) => ({ mode: 'replace', filters: [v.title && { column: 'title', op: 'contains', value: v.title, to: null, values: null, join: null }, v.status && { column: 'status', op: 'in', value: null, to: null, values: v.status.map((x) => ST[x]), join: null }, v.qty != null && { column: 'qty', op: '>', value: String(v.qty), to: null, values: null, join: null }].filter(Boolean), customFilters: [], sort: v.sort ? [{ column: v.sort.k, direction: v.sort.d }] : [], search: '', show: [], hide: [], pin: [], order: null });
  if (process.argv[4] === 'view') { console.log(JSON.stringify(await page.evaluate(() => window.__app.agentTools.definitions.find((d) => d.name === 'deals_set_view').inputSchema)).slice(0, 3500)); await g.browser.close(); return; }
  const W = { text: 14, owner: 6, status: 5, tags: 4, due: 5, done: 3, copy: 10, fill: 7, handle: 4, ctx: 9, newRow: 5, aiAdd: 5, aiDel: 4, aiSet: 7, aiRevert: 3, aiAct: 2, aiApprove: 2, replace: 2, undo: 16, redo: 8, view: 9, page: 5, save: 3, outside: 1, multi: 5, group: 2 };
  const bag = Object.entries(W).flatMap(([k, n]) => Array(n).fill(k));
  for (let i = 0; i < STEPS && bad.length < 6; i++) {
    const name = pick(bag); const from = await evn(); let label;
    try {
      if (name === 'undo' || name === 'redo') { const n = 1 + ri(4); await page.evaluate(() => window.__app.grid.current.focus()); for (let k = 0; k < n; k++) await page.keyboard.press(name === 'undo' ? 'Control+z' : 'Control+y'); await g.wait(150); const before = p; p = name === 'undo' ? Math.max(0, p - n) : Math.min(H.length - 1, p + n); label = `${name}×${n} (${before}→${p})`; }
      else { label = await ops[name](); }
    } catch (e) { if (e instanceof Hid) label = `${name} 隠れた列`; else label = `${name} 台本の失敗 ${e.message.slice(0, 160).replace(/\n/g, ' ')}`; if (!(e instanceof Hid)) console.log('  !', i, label); await g.key('Escape'); await g.key('Escape'); }
    trace.push(`${i}:${label ?? name + '(なし)'}`);
    if (name !== 'undo' && name !== 'redo') { const evs = await newEv(from); for (const e of evs) { if (e === H[p]) { console.log('  同じ内容の onRowsChange', trace.at(-1)); } H = H.slice(0, p + 1); H.push(e); p++; } if (H.length > 101) { const d = H.length - 101; H = H.slice(d); p -= d; } }
    await check(); if (process.env.V) console.log(trace.at(-1));
  }
  // 最後に全部戻す→やり直す
  const last = H[p]; const up = p; await page.evaluate(() => window.__app.grid.current.focus()); for (let k = 0; k < up; k++) await page.keyboard.press('Control+z'); await g.wait(400); p = 0; trace.push('全部戻す'); await check(); for (let k = 0; k < up; k++) await page.keyboard.press('Control+y'); await g.wait(400); p = up; trace.push('全部やり直す'); await check(); if (H[p] !== last) report('最後', 0);
  console.log(`seed ${seed0} 手数 ${trace.length} NG ${bad.length} 履歴 ${H.length} 行 ${(await g.rows()).length} logs`, [...new Set(g.logs)].slice(0, 8)); await g.browser.close();
})().catch((e) => { console.log(e); process.exit(1); });
