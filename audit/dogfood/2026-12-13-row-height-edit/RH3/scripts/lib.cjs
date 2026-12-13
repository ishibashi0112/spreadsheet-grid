const { chromium } = require('/opt/node-tools/node_modules/playwright');
const BASE = process.env.BASE || 'http://127.0.0.1:5803/';

async function open(query = '', { width = 1400, height = 900, scale = 1, forcedColors, reducedMotion, colorScheme } = {}) {
  const browser = await chromium.launch();
  const context = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: scale, ...(colorScheme ? { colorScheme } : {}), ...(reducedMotion ? { reducedMotion } : {}) });
  await context.grantPermissions(['clipboard-read', 'clipboard-write'], { origin: BASE });
  const page = await context.newPage();
  const consoleMsgs = [];
  page.on('console', (m) => consoleMsgs.push({ type: m.type(), text: m.text().slice(0, 600) }));
  page.on('pageerror', (e) => consoleMsgs.push({ type: 'pageerror', text: String(e && e.stack || e).slice(0, 1200) }));
  if (forcedColors) await page.emulateMedia({ forcedColors });
  await page.goto(BASE + (query ? `?${query}` : ''));
  await page.waitForFunction(() => window.__rh3 && !document.querySelector('.ssg-root--loading') && document.querySelector('.ssg-body-row[data-row-index]:not([data-skeleton-row])'), null, { timeout: 120000 });
  await page.waitForTimeout(300);
  return { browser, context, page, consoleMsgs };
}

// 見えている行の矩形を読む(ペインごとに分かれているので、data-row-index ごとに上下をまとめる)
async function readRows(page) {
  return page.evaluate(() => {
    const scroller = document.querySelector('.ssg-root');
    const bodyRows = [...document.querySelectorAll('.ssg-body-row[data-row-index]')];
    const map = new Map();
    for (const el of bodyRows) {
      const idx = Number(el.getAttribute('data-row-index'));
      const r = el.getBoundingClientRect();
      const pane = el.closest('[data-pane]')?.getAttribute('data-pane') ?? '?';
      const prev = map.get(idx);
      const entry = prev || { idx, key: el.getAttribute('data-row-key'), aria: el.getAttribute('aria-rowindex'), tops: [], bottoms: [], heights: [], panes: [], cls: el.className };
      entry.tops.push(Math.round(r.top * 100) / 100);
      entry.bottoms.push(Math.round(r.bottom * 100) / 100);
      entry.heights.push(Math.round(r.height * 100) / 100);
      entry.panes.push(pane);
      map.set(idx, entry);
    }
    return [...map.values()].sort((a, b) => a.idx - b.idx);
  });
}

module.exports = { open, readRows, BASE };

// 見えている範囲と行の矩形を照らし合わせる。idxToRowIndex: data-row-index → rows の番号(並べ替えなしなら同じ)
async function checkLayout(page, label, { expectHeights = true, byKey = false } = {}) {
  const data = await page.evaluate(({ expectHeights, byKey }) => {
    const sc = document.querySelector('.ssg-scroll-container');
    const scr = sc.getBoundingClientRect();
    const headerRows = [...document.querySelectorAll('.ssg-header-row')];
    const headerBottom = Math.max(...headerRows.map((h) => h.getBoundingClientRect().bottom));
    const bodyBottom = scr.top + sc.clientHeight;
    const els = [...document.querySelectorAll('.ssg-body-row[data-row-index]')].filter((el) => el.getAttribute('data-pane') === 'center' || !el.getAttribute('data-pane'));
    const rows = els.map((el) => {
      const r = el.getBoundingClientRect();
      const idx = Number(el.getAttribute('data-row-index'));
      return { idx, key: el.getAttribute('data-row-key'), aria: Number(el.getAttribute('aria-rowindex')), top: r.top, bottom: r.bottom, h: r.height, cls: el.className, sticky: el.closest('[class*="sticky"]') ? 1 : 0, label: el.hasAttribute('data-ssg-label-row') };
    }).sort((a, b) => a.idx - b.idx || a.top - b.top);
    const bands = [...document.querySelectorAll('.ssg-detail-band')].map((b) => { const r = b.getBoundingClientRect(); return { top: r.top, bottom: r.bottom, h: r.height }; });
    const exp = {};
    if (expectHeights) for (const r of rows) exp[r.idx] = byKey ? (r.key == null ? null : window.__rh3.heightOfKey(r.key)) : window.__rh3.heightOf(r.idx);
    const overlay = document.querySelector('.ssg-active-cell-overlay');
    const shell = document.querySelector('.ssg-shell');
    const adId = shell?.getAttribute('aria-activedescendant');
    const adEl = adId ? document.getElementById(adId) : null;
    const or = overlay ? overlay.getBoundingClientRect() : null;
    const cr = adEl ? adEl.getBoundingClientRect() : null;
    return { bands, scrollTop: sc.scrollTop, scrollHeight: sc.scrollHeight, headerBottom, bodyBottom, rows, exp, active: or || cr ? { overlayTop: or && or.top, overlayBottom: or && or.bottom, overlayH: or && or.height, cellTop: cr && cr.top, cellBottom: cr && cr.bottom, row: adEl?.closest('.ssg-body-row')?.getAttribute('data-row-index') ?? null, aria: adEl?.closest('.ssg-body-row')?.getAttribute('aria-rowindex') ?? null, col: adEl?.getAttribute('data-ssg-col-key') } : null };
  }, { expectHeights, byKey });
  const issues = [];
  const rows = data.rows.filter((r) => !r.cls.includes('placeholder'));
  // 重複(同じ index が 2 つ = 縦固定の複製)を除く
  const seen = new Map();
  for (const r of rows) {
    if (!seen.has(r.idx)) seen.set(r.idx, r);
    else seen.get(r.idx).dup = (seen.get(r.idx).dup || 0) + 1;
  }
  const uniq = [...seen.values()];
  for (let i = 0; i < uniq.length; i++) {
    const r = uniq[i];
    if (expectHeights && data.exp[r.idx] != null && !r.cls.includes('detail') && Math.abs(r.h - data.exp[r.idx]) > 0.6) issues.push(`row ${r.idx} height ${r.h} != expected ${data.exp[r.idx]}`);
    if (i > 0) {
      const p = uniq[i - 1];
      if (r.idx === p.idx + 1) {
        const gap = r.top - p.bottom;
        const band = data.bands.find((b) => Math.abs(b.top - p.bottom) < 0.6 && Math.abs(b.bottom - r.top) < 0.6);
        if (Math.abs(gap) > 0.6 && !band) issues.push(`gap/overlap between ${p.idx} and ${r.idx}: ${gap.toFixed(2)}px`);
        if (band) p.bandAfter = band.h;
        if (r.aria && p.aria && r.aria !== p.aria + 1) issues.push(`aria-rowindex jump ${p.aria} -> ${r.aria} at idx ${p.idx}->${r.idx}`);
      } else issues.push(`index jump ${p.idx} -> ${r.idx}`);
    }
  }
  // 見える範囲が埋まっているか
  const vis = uniq.filter((r) => r.bottom > data.headerBottom + 0.5 && r.top < data.bodyBottom - 0.5);
  if (vis.length === 0) issues.push('no visible rows');
  else {
    const bandAbove = data.bands.find((b) => b.top <= data.headerBottom + 0.6 && Math.abs(b.bottom - vis[0].top) < 0.6);
    if (vis[0].top > data.headerBottom + 0.6 && !bandAbove) issues.push(`blank above first visible row: ${(vis[0].top - data.headerBottom).toFixed(2)}px (idx ${vis[0].idx})`);
    const last = vis[vis.length - 1];
    const lastBand = data.bands.find((b) => Math.abs(b.top - last.bottom) < 0.6);
    const lastBottom = lastBand ? lastBand.bottom : last.bottom;
    if (lastBottom < data.bodyBottom - 0.6) issues.push(`blank below last visible row: ${(data.bodyBottom - lastBottom).toFixed(2)}px (idx ${last.idx})`);
  }
  if (data.active) {
    const a = data.active;
    const top = a.overlayTop ?? a.cellTop, bottom = a.overlayBottom ?? a.cellBottom;
    if (top != null && (top < data.headerBottom - 0.6 || bottom > data.bodyBottom + 0.6)) a.partlyHidden = `active ${top.toFixed(1)}..${bottom.toFixed(1)} vs body ${data.headerBottom.toFixed(1)}..${data.bodyBottom.toFixed(1)}`;
    if (a.overlayTop != null && a.cellTop != null && (Math.abs(a.overlayTop - a.cellTop) > 0.6 || Math.abs(a.overlayBottom - a.cellBottom) > 0.6)) a.overlayMismatch = `overlay ${a.overlayTop.toFixed(1)}-${a.overlayBottom.toFixed(1)} cell ${a.cellTop.toFixed(1)}-${a.cellBottom.toFixed(1)}`;
  }
  return { label, scrollTop: data.scrollTop, scrollHeight: data.scrollHeight, first: vis[0]?.idx, last: vis[vis.length - 1]?.idx, firstTop: vis[0] && +(vis[0].top - data.headerBottom).toFixed(2), count: vis.length, active: data.active, issues, headerBottom: data.headerBottom, bodyBottom: data.bodyBottom, vis };
}

module.exports.checkLayout = checkLayout;
