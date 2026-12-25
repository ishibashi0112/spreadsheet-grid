import { createRequire } from 'node:module';
const playwright = createRequire('/opt/node22/lib/node_modules/')('playwright');
import { writeFileSync, appendFileSync, mkdirSync, existsSync, readFileSync } from 'node:fs';
import { makeCfg, makeOps } from './gen.mjs';
const { chromium } = playwright;
export const BASE = process.env.V3_BASE ?? 'http://127.0.0.1:5341/';
export async function launch() {
  const browser = await chromium.launch();
  const context = await browser.newContext({ viewport: { width: 1100, height: 520 }, permissions: ['clipboard-read', 'clipboard-write'] });
  return { browser, context };
}
export const IGNORE = [/ResizeObserver loop/];
const settle = (page) => page.evaluate(() => new Promise((res) => requestAnimationFrame(() => requestAnimationFrame(() => setTimeout(res, 0)))));
const interj = async (page, d) => { if (d) { await page.evaluate((d) => { d.ext ? window.__v3.external(d.ext, d.a, d.b) : window.__v3.callHandle(d.h, d.a, d.b); }, d); await settle(page); } };
export async function doOp(page, op) {
  const pick = (a, b) => page.evaluate(([a, b]) => window.__v3.pickCell(a, b), [a, b]);
  const pickEl = (s, a) => page.evaluate(([s, a]) => window.__v3.pickEl(s, a), [s, a]);
  const m = page.mouse; const k = page.keyboard;
  switch (op.op) {
    case 'click': { const c = await pick(op.a, op.b); if (!c) return 'no'; if (op.mod) await k.down(op.mod); await m.click(c.x, c.y); if (op.mod) await k.up(op.mod); return c; }
    case 'dbl': { const c = await pick(op.a, op.b); if (!c) return 'no'; await m.dblclick(c.x, c.y); return c; }
    case 'key': await k.press(op.key); return 'ok';
    case 'type': await k.type(op.text); if (op.then) await k.press(op.then); return 'ok';
    case 'paste': await page.evaluate((t) => { const dt = new DataTransfer(); dt.setData('text/plain', t); (document.activeElement ?? document.body).dispatchEvent(new ClipboardEvent('paste', { clipboardData: dt, bubbles: true, cancelable: true })); }, op.text); return 'ok';
    case 'h': return page.evaluate((o) => window.__v3.callHandle(o.name, o.a, o.b), op);
    case 'ext': return page.evaluate((o) => window.__v3.external(o.name, o.a, o.b), op);
    case 'drag': { const c = await pick(op.a, op.b); const d = await pick(op.c, op.d); if (!c || !d) return 'no'; if (op.mod) await k.down(op.mod); await m.move(c.x, c.y); await m.down(); await m.move((c.x + d.x) / 2, (c.y + d.y) / 2); await interj(page, op.during); await m.move(d.x, d.y); await settle(page); await m.up(); if (op.mod) await k.up(op.mod); return { c, d }; }
    case 'fillDrag': { const h = await pickEl('.ssg-fill-handle', 0); const d = await pick(op.c, op.d); if (!h || !d) return 'no'; await m.move(h.x, h.y); await m.down(); await m.move((h.x + d.x) / 2, (h.y + d.y) / 2); await interj(page, op.during); await m.move(d.x, d.y); await settle(page); await m.up(); return { h, d }; }
    case 'rowDrag': { const h = await pickEl('.ssg-row-drag-handle, [class*="row-drag-grip"], [class*="drag-handle"]', op.a); const d = await pick(op.c, 0.3); if (!h || !d) return 'no'; await m.move(h.x, h.y); await m.down(); await m.move(h.x, h.y + 8); await m.move(h.x, (h.y + d.y) / 2); await interj(page, op.during); await m.move(h.x, d.y + 4); await settle(page); await m.up(); return { h, d }; }
    case 'colDrag': { const h = await pickEl('.ssg-header-cell [class*="grip"], .ssg-header-drag-handle', op.a); const t = await pickEl('.ssg-header-cell[data-ssg-col-key]', op.c); if (!h || !t) return 'no'; await m.move(h.x, h.y); await m.down(); await m.move(h.x + 10, h.y); await m.move((h.x + t.x) / 2, h.y); await interj(page, op.during); await m.move(t.x, h.y); await settle(page); await m.up(); return { h, t }; }
    case 'ctx': { const c = await pick(op.a, op.b); if (!c) return 'no'; await m.click(c.x, c.y, { button: 'right' }); await settle(page); await interj(page, op.during); const it = await pickEl('.ssg-context-menu button:not([disabled]), [role="menu"] [role="menuitem"]:not([disabled])', op.item); if (!it) { await k.press('Escape'); return 'nomenu'; } if (/削除|切り取り|内容|貼り付け/.test(it.text) || op.item < 0.7) await m.click(it.x, it.y); else await k.press('Escape'); return { c, it }; }
    case 'colMenu': { const h = await pickEl('.ssg-header-menu-btn, [class*="column-menu-btn"], .ssg-header-cell button[aria-haspopup="menu"]', op.a); if (!h) return 'no'; await m.click(h.x, h.y); await settle(page); await interj(page, op.during); const it = await pickEl('[role="menu"] [role^="menuitem"]:not([disabled])', op.item); if (!it) { await k.press('Escape'); return 'nomenu'; } await m.click(it.x, it.y); return { h, it }; }
    case 'header': { const h = await pickEl('.ssg-header-cell[data-ssg-col-key]', op.a); if (!h) return 'no'; if (op.mod) await k.down(op.mod); await m.click(h.x, h.y); if (op.mod) await k.up(op.mod); return h; }
    case 'btn': { const h = await pickEl(op.sel, op.a); if (!h) return 'no'; await m.click(h.x, h.y); return h; }
    case 'imeComp': { const cdp = page.__cdp ?? (page.__cdp = await page.context().newCDPSession(page)); await cdp.send('Input.imeSetComposition', { text: op.text, selectionStart: op.text.length, selectionEnd: op.text.length }).catch(() => {}); await settle(page); await interj(page, op.during); await cdp.send('Input.insertText', { text: op.text }).catch(() => {}); return 'ok'; }
    case 'outside': { const h = await pickEl('#outside', 0); if (!h) return 'no'; await m.click(h.x, h.y); return 'ok'; }
    case 'burst': return page.evaluate((cs) => { for (const d of cs) d.ext ? window.__v3.external(d.ext, d.a, d.b) : window.__v3.callHandle(d.h, d.a, d.b); }, op.calls);
    case 'undoRedoAll': return undoRedoAll(page);
    default: throw new Error(op.op);
  }
}
async function undoRedoAll(page) {
  await page.keyboard.press('Escape'); await page.keyboard.press('Escape'); await page.evaluate(() => window.__v3.external('unloadAll', 0, 0)); await settle(page);
  return page.evaluate(async () => {
    const w = () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => setTimeout(r, 0))));
    window.__rejectNext = false; const v = window.__v3; v.external('unloadAll', 0, 0); const g = v.grid(); if (!g) return 'no';
    g.commitNewRow?.(); g.stopRowEdit?.({ cancel: true }); await w();
    const states = [v.rowsJson()]; let n = 0;
    while (g.canUndo() && n < 130) { g.undo(); await w(); states.push(v.rowsJson()); n += 1; }
    const bad = [];
    if (window.__base && !g.canUndo() && v.rowsJson() !== window.__base) { const a = JSON.parse(window.__base); const b = v.rows(); const d = []; if (a.length !== b.length) d.push(`行の数 ${b.length}≠${a.length}`); a.forEach((r, i) => { if (JSON.stringify(r) !== JSON.stringify(b[i]) && d.length < 3) d.push(`${i}: ${JSON.stringify(b[i])} ≠ ${JSON.stringify(r)}`); }); bad.push(`全部戻しても外から渡した行に戻らない (${n} 回) ${d.join(' ; ')}`); }
    for (let i = n; i > 0; i -= 1) { if (!g.canRedo()) { bad.push(`redo ${n - i} 回目でやり直せない (${n} 回戻した)`); break; } g.redo(); await w(); if (v.rowsJson() !== states[i - 1]) { bad.push(`undo×${n} → redo×${n - i + 1} で行が違う`); break; } }
    return bad.length ? { bad } : `undo${n}`;
  });
}
export const KNOWN = [['K1', /standardContextMenu\.ts|relocate/]];
const known = (bad) => KNOWN.find(([, re]) => bad.some((b) => re.test(b)))?.[0] ?? null;
const NAV = new Set(['click', 'dbl', 'drag', 'header', 'outside']);
// 1 つの種を流す。最初の違反で止める。
export async function runSeq(context, cfg, ops, { trace = false } = {}) {
  const page = await context.newPage();
  page.setDefaultTimeout(8000);
  const errs = [];
  page.on('pageerror', (e) => errs.push(`[pageerror] ${e.message} ${(e.stack ?? '').split('\n').slice(1, 6).join(' | ')}`));
  page.on('dialog', (d) => d.dismiss().catch(() => {}));
  let result = null;
  const log = [];
  try {
    await page.goto(`${BASE}?cfg=${encodeURIComponent(JSON.stringify(cfg))}`);
    await page.waitForFunction(() => window.__ready === true && window.__v3.grid(), null, { timeout: 20000 });
    await page.waitForTimeout(100);
    await page.evaluate(() => { window.__errors.length = 0; });
    let prev = await page.evaluate(() => window.__v3.after());
    for (let i = 0; i < ops.length; i += 1) {
      const op = ops[i];
      const pre = { s: prev.s };
      let ret;
      const t0 = Date.now();
      ret = await Promise.race([doOp(page, op), new Promise((_, rej) => setTimeout(() => rej(new Error('操作が 15 秒で終わらない(固まった?)')), 15000))]);
      const now = await page.evaluate(() => window.__v3.after());
      prev = now;
      const { bad, evs } = now;
      if (ret && ret.bad) bad.push(...ret.bad);
      const thrown = evs.some((e) => e.type === 'reenter' && e.call === 'throw');
      // 書いた所の確かめ: 動くだけの操作で書くのは、開いていたエディタのセルだけ
      const rowEvs = evs.filter((e) => e.type === 'rows');
      for (const e of rowEvs) {
        if (e.dup) bad.push(`onRowsChange に同じキーの行が 2 つ`);
        if (e.bad) bad.push(`onRowsChange に空の行`);
      }
      if (NAV.has(op.op) && !op.during && !evs.some((e) => e.type === 'reenter') && !pre.s.editing && op.op !== 'click' && op.op !== 'dbl') for (const e of rowEvs) if (e.cells.length || e.removed.length) bad.push(`編集中でないのに ${op.op} で書いた ${JSON.stringify(e).slice(0, 160)}`);
      // 書いてよいセル: 開いていたエディタ・アクティブセル・選択(手の前か後)。行の追加は別。
      const clean = !op.during && !evs.some((e) => e.type === 'reenter' || e.type === 'ext') && !cfg.span && !cfg.colSpan && !pre.s.rowEdit && !pre.s.menu;
      const rowEditNow = now.rowEditProp;
      if (clean && pre.s.focus === 'grid' && !rowEditNow) {
        const post = now.s;
        const ok = new Set([pre.s.edit, pre.s.active, ...pre.s.sel, ...post.sel, post.active]);
        const cutPaste = op.op === 'key' && op.key === 'Control+v';
        if (['type', 'key', 'click', 'dbl', 'drag', 'header', 'outside'].includes(op.op) && !cutPaste) for (const e of rowEvs) {
          const out = e.cells.filter((c) => !ok.has(c) && !(Number(c.split('/')[0]) > 5000 && Number(c.split('/')[0]) < 8000));
          if (out.length && !/^Control\+[zyh]/.test(op.key ?? '')) bad.push(`${op.op} ${op.key ?? op.text ?? ''} で関係ないセルに書いた ${out.slice(0, 5)} (前: 編集 ${pre.s.edit} アクティブ ${pre.s.active} 選択 ${pre.s.sel.slice(0, 4)})`);
        }
        // 打った文字がアクティブセルに入る
        if (op.op === 'type' && (op.then === 'Enter' || op.then === 'Tab') && !pre.s.edit && !pre.s.editing && !pre.s.busy && /^[ -~]+$/.test(op.text) && pre.s.active && /\/(name|note)$/.test(pre.s.active)) {
          const [k, c] = pre.s.active.split('/');
          const v = await page.evaluate(([k, c]) => { const r = window.__v3.rows().find((x) => String(x.id) === k); return r ? { v: r[c], label: r.label } : null; }, [k, c]);
          const blocked = (cfg.canEdit && Number(k) % 6 === 0) || (cfg.reject && c === 'name' && op.text.includes('x')) || cfg.ime;
          if (v && !v.label && !blocked && v.v !== op.text && k !== 'null') bad.push(`${pre.s.active} に「${op.text}」を打って ${op.then} したのに「${v.v}」`);
        }
      }
      const pageErrs = [...errs.splice(0), ...now.errs].filter((x) => !IGNORE.some((g) => g.test(x)) && !(thrown && /V3 わざと/.test(x)) && !/V3 わざと/.test(x));
      if (pageErrs.length) bad.push(...pageErrs.map((x) => `ERR ${x.slice(0, 900)}`));
      log.push({ i, op, ret: typeof ret === 'object' ? JSON.stringify(ret)?.slice(0, 160) : ret, ms: Date.now() - t0, ev: evs.map((e) => (e.type === 'rows' ? `rows${JSON.stringify({ c: e.cells, a: e.added, r: e.removed })}` : e.type === 'ext' ? `ext:${e.name}` : e.type === 'reenter' ? `re:${e.name}:${e.call}` : e.type === 'active' ? `act:${e.x ? `${e.x.k}/${e.x.c}` : 'null'}` : e.type)).join(' ').slice(0, 300) });
      if (trace) console.log(JSON.stringify(log.at(-1)));
      if (bad.length) { result = { step: i, op, bad, known: known(bad) }; break; }
    }
    if (!result) {
      await page.evaluate(() => { window.__v3.external('unloadAll', 0, 0); }); await settle(page);
      const ur = await undoRedoAll(page); await settle(page);
      const now = await page.evaluate(() => window.__v3.after());
      const bad = [...(ur?.bad ?? []), ...now.bad, ...now.errs.filter((x) => !IGNORE.some((g) => g.test(x)) && !/V3 わざと/.test(x)).map((x) => `ERR ${x.slice(0, 600)}`)];
      if (bad.length) result = { step: ops.length, op: 'undoRedoAll', bad };
    }
    if (!result) {
      const live = await liveness(page);
      if (live) result = { step: ops.length, op: 'liveness', bad: [live] };
    }
  } catch (e) {
    result = { step: log.length, op: ops[log.length], bad: [`DRIVER ${e.message.split('\n')[0]}`, ...errs.slice(0, 2)] };
  }
  await Promise.race([page.close().catch(() => {}), new Promise((r) => setTimeout(r, 3000))]);
  return { result, log };
}
async function liveness(page) {
  for (let i = 0; i < 4; i += 1) await page.keyboard.press('Escape');
  await page.mouse.move(5, 5); await page.mouse.up();
  await page.evaluate(() => { window.__v3.external('unloadAll', 0, 0); window.__v3.external('restore', 0, 0); window.__v3.external('colRestore', 0, 0); window.__rejectNext = false; });
  await settle(page);
  await page.evaluate(() => { const g = window.__v3.grid(); g.closeFind(); g.closeFilterManager(); g.applyState({ sort: [], filters: { globalText: '', columnFilters: {}, advancedFilter: null } }); g.expandAllGroups?.(); g.scrollToTop(); g.setScrollPosition({ left: 0, top: 0 }); g.setPage(0); });
  await page.waitForTimeout(150);
  const bad = await page.evaluate(() => window.__v3.check());
  if (bad.length) return `最後の片付けの後: ${bad.join(' / ')}`;
  const c = await page.evaluate(() => window.__v3.visibleCells().find((x) => x.c === 'name' && Number(x.k) % 6 !== 0 && Number(x.k) < 8000) ?? null);
  if (!c) return null;
  await page.mouse.click(c.x, c.y);
  await page.keyboard.type('zz9'); await page.keyboard.press('Enter'); await page.keyboard.press('Escape');
  if (await page.evaluate(() => window.__v3.cfg.editRow || window.__v3.grid().getCapabilities?.().rowEdit)) await page.evaluate(() => window.__v3.grid().stopRowEdit());
  await settle(page);
  const v = await page.evaluate((k) => window.__v3.rows().find((r) => String(r.id) === k)?.name, c.k);
  if (v !== 'zz9') return `最後に ${c.k}/name へ打っても入らない (今「${v}」)`;
  return null;
}
if (process.argv[1].endsWith('run.mjs')) {
  const [from, to, steps, out] = [Number(process.argv[2] ?? 1), Number(process.argv[3] ?? 10), Number(process.argv[4] ?? 60), process.argv[5] ?? '/tmp/audit28/v3-out'];
  mkdirSync(out, { recursive: true });
  let { browser, context } = await launch();
  let n = 0; let fails = 0; const known_ = {}; const cov = {};
  for (let seed = from; seed <= to; seed += 1) {
    const cfg = makeCfg(seed); const ops = makeOps(seed, steps);
    const { result, log } = await runSeq(context, cfg, ops).catch((e) => ({ result: { step: -1, bad: ['CRASH ' + e.message] }, log: [] }));
    n += log.length; for (const l of log) { const x = (cov[l.op.op] ??= [0, 0, 0]); x[0] += 1; if (l.ret === 'no' || l.ret === 'nomenu' || l.ret === undefined) x[1] += 1; if (/rows\{/.test(l.ev)) x[2] += 1; }
    if (result) { fails += 1; writeFileSync(`${out}/${seed}.json`, JSON.stringify({ seed, cfg, ops: ops.slice(0, Math.max(0, result.step) + 1), result, log: log.slice(-12) }, null, 1)); if (result.known) { known_[result.known] = (known_[result.known] ?? 0) + 1; } else console.log(`seed ${seed} step ${result.step} ${JSON.stringify(result.op)} :: ${result.bad.join(' ¦ ').slice(0, 420)}`); }
    if (seed % 10 === 0) console.log(`.. ${seed} steps ${n} ${JSON.stringify(known_)} ${JSON.stringify(cov)}`);
    if (seed % 25 === 0) { await browser.close().catch(() => {}); ({ browser, context } = await launch()); }
  }
  console.log(`done seeds ${from}-${to} steps ${n} fails ${fails} known ${JSON.stringify(known_)}`);
  await browser.close();
}