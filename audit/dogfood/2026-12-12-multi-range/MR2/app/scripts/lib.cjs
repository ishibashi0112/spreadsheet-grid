// Playwright の共通の手伝い
const { chromium } = require('playwright');

const BASE = process.env.BASE ?? 'http://localhost:3792';

async function open({ path = '/', mac = false, mobile = false, width = 1280, height = 800, scale = 1, failRate = 0 } = {}) {
  const browser = await chromium.launch();
  const ctxOpts = { viewport: { width, height }, deviceScaleFactor: scale };
  if (mac) {
    ctxOpts.userAgent =
      'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';
  }
  if (mobile) {
    ctxOpts.hasTouch = true;
    ctxOpts.isMobile = true;
    ctxOpts.userAgent =
      'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1';
  }
  const context = await browser.newContext(ctxOpts);
  await context.grantPermissions(['clipboard-read', 'clipboard-write'], { origin: BASE });
  if (mac) {
    await context.addInitScript(() => {
      Object.defineProperty(Navigator.prototype, 'platform', { get: () => 'MacIntel' });
      Object.defineProperty(Navigator.prototype, 'userAgentData', {
        get: () => ({ platform: 'macOS', mobile: false, brands: [{ brand: 'Google Chrome', version: '131' }] }),
      });
    });
  }
  await context.addInitScript((rate) => {
    window.__failRate = rate;
  }, failRate);
  const page = await context.newPage();
  const logs = [];
  page.on('console', (m) => logs.push(`[${m.type()}] ${m.text()}`));
  page.on('pageerror', (e) => logs.push(`[pageerror] ${e.message}`));
  await page.goto(BASE + path);
  return { browser, context, page, logs };
}

async function waitForGrid(page) {
  await page.waitForSelector('[role="grid"]');
  await page.waitForFunction(() => document.querySelectorAll('[role="gridcell"][aria-colindex]').length > 20, null, {
    timeout: 30000,
  });
  await page.waitForFunction(() => !document.querySelector('[aria-busy="true"]'), null, { timeout: 30000 }).catch(() => {});
  await page.waitForTimeout(300);
}

// aria-rowindex / aria-colindex(1 始まり、見出しの行を含む)でセルを探す
async function cellBox(page, rowIdx, colIdx) {
  const loc = page.locator(`[role="row"][aria-rowindex="${rowIdx}"] [role="gridcell"][aria-colindex="${colIdx}"]`).first();
  return loc.boundingBox();
}

async function clickCell(page, rowIdx, colIdx, { mod } = {}) {
  const b = await cellBox(page, rowIdx, colIdx);
  if (!b) throw new Error(`cell ${rowIdx},${colIdx} not found`);
  if (mod) await page.keyboard.down(mod);
  await page.mouse.click(b.x + b.width / 2, b.y + b.height / 2);
  if (mod) await page.keyboard.up(mod);
}

async function dragCells(page, from, to, { mod } = {}) {
  const a = await cellBox(page, from[0], from[1]);
  const b = await cellBox(page, to[0], to[1]);
  if (mod) await page.keyboard.down(mod);
  await page.mouse.move(a.x + a.width / 2, a.y + a.height / 2);
  await page.mouse.down();
  await page.mouse.move((a.x + b.x) / 2 + b.width / 2, (a.y + b.y) / 2 + b.height / 2, { steps: 4 });
  await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2, { steps: 4 });
  await page.mouse.up();
  if (mod) await page.keyboard.up(mod);
}

async function ranges(page) {
  return page.evaluate(() => window.__grid?.getSelectionRanges());
}

async function bottomBar(page) {
  return page.evaluate(() => {
    const bar = document.querySelector('.ssg-bottom-bar, [class*="bottom-bar"]');
    return bar ? bar.textContent : null;
  });
}

async function selectedCells(page) {
  return page.evaluate(() =>
    [...document.querySelectorAll('[role="gridcell"][aria-selected="true"]')].map(
      (c) => `${c.closest('[role="row"]').getAttribute('aria-rowindex')}:${c.getAttribute('aria-colindex')}`,
    ),
  );
}

async function overlays(page) {
  return page.evaluate(() =>
    [...document.querySelectorAll('[class*="ssg-selection-overlay"]')].map((e) => {
      const r = e.getBoundingClientRect();
      return { cls: e.className, x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height) };
    }),
  );
}

module.exports = { open, waitForGrid, cellBox, clickCell, dragCells, ranges, bottomBar, selectedCells, overlays, BASE };

async function snapshotRows(page) {
  return page.evaluate(() => JSON.parse(JSON.stringify(window.__rows)));
}
function diffRows(before, after) {
  const out = [];
  const byId = new Map(before.map((r) => [r.id, r]));
  for (const r of after) {
    const b = byId.get(r.id);
    if (!b) { out.push(`+row ${r.id}`); continue; }
    for (const k of Object.keys(r)) if (JSON.stringify(r[k]) !== JSON.stringify(b[k])) out.push(`id${r.id}.${k}: ${JSON.stringify(b[k])} -> ${JSON.stringify(r[k])}`);
  }
  if (after.length !== before.length) out.push(`length ${before.length} -> ${after.length}`);
  return out;
}
async function bar(page) {
  return page.locator('.ssg-bar--bottom').textContent();
}
module.exports.snapshotRows = snapshotRows;
module.exports.diffRows = diffRows;
module.exports.bar = bar;

// 列見出しの名前の上を押す(⋮ を避ける)
async function clickHeader(page, colIdx, { mod } = {}) {
  const h = page.locator(`[role="columnheader"][aria-colindex="${colIdx}"]`).first();
  const box = await h.boundingBox();
  const title = await h.evaluate((el) => {
    const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
    let n;
    while ((n = walker.nextNode())) {
      if (n.textContent.trim() && n.textContent.trim() !== '⋮') {
        const r = document.createRange();
        r.selectNodeContents(n);
        const b = r.getBoundingClientRect();
        return { x: b.x + b.width / 2, y: b.y + b.height / 2 };
      }
    }
    return null;
  });
  const p = title ?? { x: box.x + box.width / 2, y: box.y + box.height / 2 };
  if (mod) await page.keyboard.down(mod);
  await page.mouse.click(p.x, p.y);
  if (mod) await page.keyboard.up(mod);
}
module.exports.clickHeader = clickHeader;
