// 1.0 と 2.0 で同じ台本を流すための共通部品。
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');

const OUT = path.resolve(__dirname, '..', 'out');

async function open({ base, gridExpr, viewport, label, clearStorage = true, initScript }) {
  const browser = await chromium.launch();
  const context = await browser.newContext({
    viewport: viewport || { width: 1400, height: 900 },
    deviceScaleFactor: 1,
    acceptDownloads: true,
    locale: 'ja-JP',
    timezoneId: 'Asia/Tokyo',
  });
  await context.grantPermissions(['clipboard-read', 'clipboard-write'], { origin: new URL(base).origin });
  // 日付を固定(today() や「今日」がずれないように)
  await context.addInitScript(() => {
    const fixed = new Date('2026-12-17T10:00:00+09:00').getTime();
    const RealDate = Date;
    // eslint-disable-next-line no-global-assign
    Date = class extends RealDate {
      constructor(...a) {
        if (a.length === 0) super(fixed + Math.floor(performance.now()));
        else super(...a);
      }
      static now() {
        return fixed + Math.floor(performance.now());
      }
    };
    // 決まった乱数
    let a = 12345;
    Math.random = () => {
      a = (a + 0x6d2b79f5) >>> 0;
      let t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  });
  if (initScript) await context.addInitScript(initScript);
  const page = await context.newPage();
  const logs = [];
  page.on('console', (m) => {
    if (m.type() === 'debug') return;
    const t = m.text();
    if (/\[vite\]|Download the React DevTools/.test(t)) return;
    logs.push(`[${m.type()}] ${t}`);
  });
  page.on('pageerror', (e) => logs.push(`[pageerror] ${e.message}\n${(e.stack || '').split('\n').slice(0, 4).join('\n')}`));
  if (clearStorage) {
    await page.goto(base);
    await page.evaluate(() => localStorage.clear());
  }
  await page.goto(base);
  await page.waitForSelector('.ssg-body-cell');
  await page.waitForTimeout(600);
  const dir = path.join(OUT, label);
  fs.mkdirSync(dir, { recursive: true });
  const steps = [];
  const ctx = { browser, context, page, logs, dir, steps, gridExpr, label };
  ctx.snap = (name, opts) => snap(ctx, name, opts);
  ctx.shot = (name) => page.screenshot({ path: path.join(dir, name + '.png') });
  ctx.done = async () => {
    fs.writeFileSync(path.join(dir, 'steps.json'), JSON.stringify(steps, null, 1));
    fs.writeFileSync(path.join(dir, 'console.txt'), logs.join('\n'));
    await browser.close();
  };
  return ctx;
}

async function snap(ctx, name, opts = {}) {
  const { page, gridExpr, logs, steps, dir } = ctx;
  await page.waitForTimeout(opts.wait ?? 250);
  const data = await page.evaluate(
    ({ gridExpr, rootSel }) => {
      // eslint-disable-next-line no-eval
      const grid = eval(gridExpr);
      const log = (window.__log || []).splice(0);
      const root = rootSel ? document.querySelector(rootSel).closest('.ssg-root') : document.querySelector('.ssg-root');
      const rows = new Map();
      for (const r of root.querySelectorAll('[role="row"]')) {
        if (r.closest('.ssg-detail-row, [data-ssg-detail]') && r.closest('.ssg-root') !== root) continue;
        if (r.closest('.ssg-root') !== root) continue;
        const ri = r.getAttribute('aria-rowindex') || 'x';
        const m = rows.get(ri) || new Map();
        for (const c of r.querySelectorAll('[role="gridcell"],[role="rowheader"],[role="columnheader"]')) {
          if (c.closest('.ssg-root') !== root) continue;
          const ci = c.getAttribute('aria-colindex') || 'x' + m.size;
          m.set(ci, (c.textContent || '').replace(/\s+/g, ' ').trim());
        }
        rows.set(ri, m);
      }
      const table = [...rows.entries()]
        .sort((a, b) => Number(a[0]) - Number(b[0]))
        .map(([ri, m]) => ri + ': ' + [...m.entries()].sort((a, b) => Number(a[0]) - Number(b[0])).map(([, t]) => t).join(' | '));
      const bars = [...root.querySelectorAll('.ssg-bar--top, .ssg-bar--bottom')].map((b) => b.textContent.replace(/\s+/g, ' ').trim());
      const ae = document.activeElement;
      const focus = ae
        ? [ae.tagName, ae.getAttribute('role'), ae.getAttribute('aria-label'), (ae.className || '').toString().split(' ')[0], ae.getAttribute('type')].filter(Boolean).join(' ')
        : null;
      const popups = [...document.querySelectorAll('[role="menu"],[role="dialog"],[role="listbox"],.ssg-popover,.ssg-tooltip,[role="tooltip"]')]
        .filter((e) => e.getBoundingClientRect().width > 0)
        .map((e) => `${e.getAttribute('role') || e.className.split(' ')[0]}: ${e.textContent.replace(/\s+/g, ' ').trim().slice(0, 300)}`);
      const sel = (x) => {
        try {
          return x();
        } catch (e) {
          return 'ERR ' + e.message;
        }
      };
      const ac = sel(() => grid.getActiveCell());
      return {
        log,
        state: sel(() => grid.getState()),
        active: ac && typeof ac === 'object' ? { rowKey: ac.rowKey, columnKey: ac.columnKey, rowIndex: ac.rowIndex, colIndex: ac.colIndex } : ac,
        selection: sel(() => grid.getSelection()),
        undo: sel(() => ({ canUndo: grid.canUndo(), canRedo: grid.canRedo() })),
        table,
        bars,
        focus,
        popups,
        html: root.outerHTML,
      };
    },
    { gridExpr, rootSel: opts.rootSel },
  );
  const { html, ...rest } = data;
  const idx = String(steps.length).padStart(2, '0');
  fs.writeFileSync(path.join(dir, `${idx}-${name}.html`), html);
  rest.console = logs.splice(0);
  steps.push({ step: `${idx}-${name}`, ...rest });
  if (opts.shot) await ctx.shot(`${idx}-${name}`);
  return rest;
}

async function cellLoc(page, { rowKey, colKey, root = '' }) {
  return page.locator(`${root} [data-row-key="${rowKey}"] [data-ssg-col-key="${colKey}"]`).first();
}

async function clickCell(page, q, opts = {}) {
  const loc = await cellLoc(page, q);
  await loc.scrollIntoViewIfNeeded().catch(() => {});
  // 固定列・合計行・見出しの下に隠れていたら、セルを真ん中へ寄せる(台本の押し損ねを防ぐ)
  const hidden = await loc.evaluate((e) => {
    const r = e.getBoundingClientRect();
    const t = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2);
    return !(t && (t === e || e.contains(t)));
  }).catch(() => false);
  if (hidden) {
    await loc.evaluate((e) => e.scrollIntoView({ block: 'center', inline: 'center' }));
    await page.waitForTimeout(150);
  }
  const b = await loc.boundingBox();
  if (!b) throw new Error('no cell ' + JSON.stringify(q));
  const x = b.x + (opts.dx ?? b.width / 2);
  const y = b.y + (opts.dy ?? b.height / 2);
  if (opts.modifiers) for (const m of opts.modifiers) await page.keyboard.down(m);
  if (opts.dbl) await page.mouse.dblclick(x, y);
  else await page.mouse.click(x, y, { button: opts.button || 'left' });
  if (opts.modifiers) for (const m of opts.modifiers) await page.keyboard.up(m);
  await page.waitForTimeout(opts.wait ?? 150);
  return b;
}

async function press(page, keys, wait = 120) {
  for (const k of [].concat(keys)) {
    await page.keyboard.press(k);
    await page.waitForTimeout(wait);
  }
}

module.exports = { open, snap, cellLoc, clickCell, press, OUT };
