import { createRequire } from 'node:module';
const require = createRequire('/home/user/spreadsheet-grid/package.json');
const { chromium } = require('playwright');

export const BASE = process.env.BASE ?? 'http://127.0.0.1:4301/';
export const SHOTS = '/tmp/dogfood-lazy/shots';

export async function open(query = '', { viewport = { width: 1400, height: 900 } } = {}) {
  const browser = await chromium.launch();
  const context = await browser.newContext({ viewport });
  const page = await context.newPage();
  const consoleMsgs = [];
  const jsRequests = [];
  page.on('console', (m) => {
    if (m.type() === 'error' || m.type() === 'warning') consoleMsgs.push(`[${m.type()}] ${m.text().slice(0, 400)}`);
  });
  page.on('pageerror', (e) => consoleMsgs.push(`[pageerror] ${String(e).slice(0, 400)}`));
  page.on('request', (r) => {
    const u = r.url();
    if (r.resourceType() === 'script' || u.endsWith('.js') || u.includes('.js?')) jsRequests.push(u.replace(BASE, '/'));
  });
  await page.goto(BASE + query);
  return { browser, context, page, consoleMsgs, jsRequests };
}

export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

export async function waitReady(page, timeout = 30000) {
  await page.waitForFunction(() => window.__app?.handle() != null, null, { timeout });
}

export async function gridInfo(page) {
  return page.evaluate(() => {
    const root = document.querySelector('.ssg-root');
    const h = window.__app?.handle();
    const body = root?.querySelector('.ssg-body-viewport, [data-ssg-scroll], .ssg-scroll');
    return {
      hasRoot: !!root,
      mark: root?.getAttribute('data-dogfood-mark') ?? null,
      handle: !!h,
      active: h?.getActiveCell?.() ?? null,
      selection: h?.getSelection?.() ?? null,
      scroll: h?.getScrollPosition?.() ?? null,
      canUndo: h?.canUndo?.() ?? null,
      rowCount: h?.getRowCounts?.() ?? null,
      skeleton: !!document.querySelector('.ssg-root--loading, .ssg-skeleton-row, [data-ssg-skeleton]'),
    };
  });
}

export async function markRoot(page, value = 'm1') {
  await page.evaluate((v) => document.querySelector('.ssg-root')?.setAttribute('data-dogfood-mark', v), value);
}

export async function setFlag(page, key, on = true) {
  await page.evaluate(([k, o]) => window.__app.setFlag(k, o), [key, on]);
}

export function report(results) {
  let ok = 0;
  for (const [name, pass, detail] of results) {
    if (pass) ok++;
    console.log(`${pass ? 'PASS' : 'FAIL'} ${name}${detail !== undefined ? ' :: ' + (typeof detail === 'string' ? detail : JSON.stringify(detail)) : ''}`);
  }
  console.log(`${ok}/${results.length}`);
}
