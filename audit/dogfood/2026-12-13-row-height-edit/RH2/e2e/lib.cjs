const { chromium } = require('playwright');
const BASE = process.env.BASE || 'http://localhost:3802';

const MAC_UA = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/141.0.0.0 Safari/537.36';
const IPHONE_UA = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1';

async function open(path = '/', opts = {}) {
  const browser = await chromium.launch();
  const ctxOpts = { viewport: opts.viewport || { width: 1280, height: 800 }, deviceScaleFactor: opts.dsf || 1 };
  if (opts.mac) ctxOpts.userAgent = MAC_UA;
  if (opts.mobile) Object.assign(ctxOpts, { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, userAgent: opts.ua || IPHONE_UA, deviceScaleFactor: opts.dsf || 1 });
  const context = await browser.newContext(ctxOpts);
  await context.grantPermissions(['clipboard-read', 'clipboard-write'], { origin: BASE });
  if (opts.mac) {
    await context.addInitScript(() => {
      Object.defineProperty(Navigator.prototype, 'platform', { get: () => 'MacIntel' });
      try {
        Object.defineProperty(Navigator.prototype, 'userAgentData', { get: () => ({ platform: 'macOS', mobile: false, brands: [] }) });
      } catch {}
    });
  }
  const page = await context.newPage();
  const consoleMsgs = [];
  page.on('console', (m) => consoleMsgs.push(`[${m.type()}] ${m.text()}`));
  page.on('pageerror', (e) => consoleMsgs.push(`[pageerror] ${e.message}`));
  await page.goto(BASE + path, { waitUntil: 'networkidle' });
  await page.waitForSelector('.ssg-body-row[data-row-index]');
  return { browser, context, page, consoleMsgs };
}

async function rowRects(page) {
  return page.evaluate(() => {
    const out = {};
    for (const el of document.querySelectorAll('.ssg-body-row[data-row-index]')) {
      const i = Number(el.getAttribute('data-row-index'));
      const r = el.getBoundingClientRect();
      const pane = el.closest('[data-pane]')?.getAttribute('data-pane') ?? '?';
      (out[pane] ??= []).push({ i, top: Math.round(r.top * 10) / 10, h: Math.round(r.height * 10) / 10, aria: el.getAttribute('aria-rowindex'), key: el.getAttribute('data-row-key') });
    }
    for (const k of Object.keys(out)) out[k].sort((a, b) => a.i - b.i);
    return out;
  });
}

function checkContiguous(rects) {
  const problems = [];
  for (let k = 1; k < rects.length; k++) {
    const a = rects[k - 1], b = rects[k];
    if (b.i !== a.i + 1) problems.push(`gap in index ${a.i}->${b.i}`);
    const diff = Math.round((b.top - (a.top + a.h)) * 10) / 10;
    if (Math.abs(diff) > 0.6) problems.push(`row ${a.i}->${b.i} spacing ${diff}`);
  }
  return problems;
}

async function gridLog(page) {
  return page.evaluate(() => window.__rh2.log.map((e) => `${e.type} ${JSON.stringify(e.detail)}`));
}

async function clearLog(page) {
  await page.evaluate(() => (window.__rh2.log.length = 0));
}

async function cellOf(page, rowKey, colKey) {
  return page.locator(`.ssg-body-row[data-row-key="${rowKey}"] [data-col-key="${colKey}"]`).first();
}

module.exports = { open, rowRects, checkContiguous, gridLog, clearLog, cellOf, BASE };

async function snap(page, keys = []) {
  return page.evaluate((keys) => {
    const ae = document.activeElement;
    const aeDesc = ae ? `${ae.tagName.toLowerCase()}${ae.getAttribute('data-ssg-row-edit-button') ? '[btn=' + ae.getAttribute('data-ssg-row-edit-button') + ']' : ''}${ae.className ? '.' + String(ae.className).split(' ')[0] : ''}${ae.value !== undefined && ae.tagName !== 'BUTTON' ? ' value="' + ae.value + '"' : ''}` : 'none';
    const strip = document.querySelector('.ssg-row-edit-strip');
    let stripInfo = null;
    if (strip) {
      const r = strip.getBoundingClientRect();
      const cs = getComputedStyle(strip);
      stripInfo = { text: strip.textContent, top: Math.round(r.top), bottom: Math.round(r.bottom), left: Math.round(r.left), right: Math.round(r.right), visible: cs.visibility !== 'hidden' && cs.display !== 'none' && r.height > 0, hidden: strip.hidden || strip.getAttribute('aria-hidden') };
    }
    const rows = window.__rh2.rows();
    const byId = Object.fromEntries(keys.map((k) => [k, rows.find((r) => r.id === k)]));
    const editingRow = document.querySelector('.ssg-body-row--row-editing');
    const errs = [...document.querySelectorAll('.ssg-body-cell--row-edit-error')].map((c) => c.getAttribute('data-ssg-col-key') + (c.getAttribute('aria-invalid') ? '(aria-invalid)' : ''));
    return { ae: aeDesc, strip: stripInfo, rows: byId, editingRowKey: editingRow?.getAttribute('data-row-key') ?? null, errs, log: window.__rh2.log.map((e) => `${e.type} ${JSON.stringify(e.detail)}`) };
  }, keys);
}

async function cellText(page, rowKey, colKey) {
  return page.evaluate(([k, c]) => {
    const el = document.querySelector(`.ssg-body-row[data-row-key="${k}"] [data-ssg-col-key="${c}"]`);
    return el ? el.textContent : null;
  }, [rowKey, colKey]);
}

async function cellBox(page, rowKey, colKey) {
  return page.evaluate(([k, c]) => {
    const el = document.querySelector(`.ssg-body-row[data-row-key="${k}"] [data-ssg-col-key="${c}"]`);
    if (!el) return null;
    const r = el.getBoundingClientRect();
    return { x: r.left + r.width / 2, y: r.top + r.height / 2, top: r.top, bottom: r.bottom, left: r.left, right: r.right };
  }, [rowKey, colKey]);
}

module.exports.snap = snap;
module.exports.cellText = cellText;
module.exports.cellBox = cellBox;
