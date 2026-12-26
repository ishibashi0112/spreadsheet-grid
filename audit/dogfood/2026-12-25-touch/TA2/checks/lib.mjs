import { createRequire } from 'node:module';
const require = createRequire('/opt/node22/lib/node_modules/');
let pw; try { pw = require('playwright'); } catch { pw = createRequire(import.meta.url)('playwright'); }
export const { chromium, devices } = pw;
export const BASE = process.env.BASE ?? 'http://localhost:7120';
export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let pass = 0, fail = 0; const fails = [];
export const check = (name, ok, extra = '') => { ok ? pass++ : (fail++, fails.push(name)); console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${extra !== '' ? '  -> ' + (typeof extra === 'string' ? extra : JSON.stringify(extra)) : ''}`); };
export const done = async (browser) => { await browser.close(); console.log(`\n${pass} ok / ${fail} fail`, fails); };
export async function open(browser, device, url = '/', { opts = {}, noFail = true, delay = [30, 60] } = {}) {
  const ctx = await browser.newContext({ ...device, defaultBrowserType: undefined, permissions: ['clipboard-read', 'clipboard-write'], locale: 'ja-JP', ...opts });
  const page = await ctx.newPage();
  page.logs = []; page.on('console', (m) => page.logs.push(`${m.type()}: ${m.text()}`)); page.on('pageerror', (e) => page.logs.push('pageerror: ' + e.message + '\n' + (e.stack ?? '').slice(0, 500)));
  await page.goto(BASE + url); await page.waitForFunction(() => window.__app);
  await page.evaluate(([noFail, delay]) => { if (noFail) window.__app.server.failRate = 0; window.__app.server.delay = delay; }, [noFail, delay]);
  await page.waitForSelector('#orders [data-row-key]', { timeout: 15000 }).catch(() => {});
  await sleep(500);
  const cdp = await ctx.newCDPSession(page);
  const send = (type, pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map(([x, y, id = 0]) => ({ x, y, id, radiusX: 8, radiusY: 8, force: 1 })) });
  const t = {
    page, ctx, cdp, send,
    tap: async (x, y) => { await send('touchStart', [[x, y]]); await sleep(50); await send('touchEnd', []); await sleep(200); },
    dtap: async (x, y) => { await send('touchStart', [[x, y]]); await sleep(30); await send('touchEnd', []); await sleep(80); await send('touchStart', [[x, y]]); await sleep(30); await send('touchEnd', []); await sleep(350); },
    long: async (x, y, ms = 650) => { await send('touchStart', [[x, y]]); await sleep(ms); await send('touchEnd', []); await sleep(400); },
    drag: async (x0, y0, x1, y1, { hold = 0, steps = 10, step = 20, end = true, endHold = 0 } = {}) => { await send('touchStart', [[x0, y0]]); await sleep(hold || 20); for (let i = 1; i <= steps; i++) { await send('touchMove', [[x0 + ((x1 - x0) * i) / steps, y0 + ((y1 - y0) * i) / steps]]); await sleep(step); } if (endHold) await sleep(endHold); if (end) { await send('touchEnd', []); await sleep(400); } },
    // 列のタイトルと行のキーからセルの見えている中心
    cell: async (sec, key, colTitle) => page.evaluate(([sec, key, colTitle]) => {
      const root = document.querySelector(`#${sec} .ssg-root`); if (!root) return null;
      const head = [...root.querySelectorAll('[role="columnheader"]')].find((h) => (h.textContent ?? '').trim().startsWith(colTitle) && !h.className.includes('group'));
      if (!head) return null; const hi = head.getAttribute('aria-colindex');
      const cell = [...root.querySelectorAll(`[data-row-key="${key}"] [role="gridcell"], [data-row-key="${key}"][role="gridcell"]`)].find((c) => c.getAttribute('aria-colindex') === hi);
      if (!cell) return null; const r = cell.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2, w: r.width, h: r.height, left: r.x, top: r.y, text: cell.textContent };
    }, [sec, key, colTitle]),
    handles: () => page.evaluate(() => [...document.querySelectorAll('[class*="ssg-touch-"]')].filter((e) => e.getClientRects().length).map((e) => { const r = e.getBoundingClientRect(); return { c: e.className, x: r.x + r.width / 2, y: r.y + r.height / 2, w: r.width, h: r.height }; })),
    sel: (sec) => page.evaluate((sec) => window.__app[sec].current?.getSelectionRanges?.(), sec),
    bar: () => page.evaluate(() => { const b = document.querySelector('.ssg-touch-bar'); if (!b) return null; const r = b.getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height, items: [...b.querySelectorAll('button')].map((x) => { const q = x.getBoundingClientRect(); return { t: x.textContent || x.getAttribute('aria-label'), x: q.x + q.width / 2, y: q.y + q.height / 2, w: q.width, h: q.height, dis: x.disabled }; }) }; }),
    sheet: () => page.evaluate(() => { const b = document.querySelector('.ssg-touch-sheet'); if (!b) return null; const r = b.getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height, text: b.innerText, items: [...b.querySelectorAll('button')].map((x) => { const q = x.getBoundingClientRect(); return { t: (x.innerText || x.getAttribute('aria-label') || '').trim(), x: q.x + q.width / 2, y: q.y + q.height / 2, w: q.width, h: q.height, dis: x.disabled }; }) }; }),
    // 列が見える所まで横へスクロールしてから、セルの場所を返す
    show: async (sec, key, col) => { for (let i = 0; i < 8; i++) { const c = await t.cell(sec, key, col); const vw = t.page.viewportSize().width; if (!c) { await t.page.evaluate((s) => document.querySelector(`#${s} .ssg-scroll-container`).scrollBy(200, 0), sec); await sleep(200); continue; } if (c.x > vw - 60 || c.x < 40) { await t.page.evaluate(([s, d]) => document.querySelector(`#${s} .ssg-scroll-container`).scrollBy(d, 0), [sec, c.x - vw / 2]); await sleep(250); const d = await t.cell(sec, key, col); return d; } return c; } return null; },
    press: async (where, label) => { const s = await t[where](); const it = s?.items.find((i) => i.t.startsWith(label)); if (!it) throw new Error(`${where} に「${label}」が無い: ${JSON.stringify(s?.items.map((i) => i.t))}`); await t.tap(it.x, it.y); await sleep(250); return it; },
    lines: () => page.evaluate(() => window.__app.getLines()),
    log: () => page.evaluate(() => [...window.__app.log]),
    shot: (n) => page.screenshot({ path: `/tmp/dog210/TA2/shots/${n}.png` }),
    toLines: async () => { await page.evaluate(() => document.querySelector('#lines').scrollIntoView({ block: 'start' })); await sleep(300); },
  };
  return t;
}
