import { chromium } from 'playwright-core';
import { appendFileSync } from 'node:fs';
export const FW = process.env.FW ?? 'react';
const OLD = FW.startsWith('old') ? FW.slice(3) : null;
export const BASE = OLD ? `http://old.test/${OLD}.html` : FW === 'react' ? 'http://127.0.0.1:5300/' : FW === 'solidprod' ? 'http://127.0.0.1:5302/' : 'http://127.0.0.1:5301/';
let browser;
export async function start(opt = {}) {
  browser ??= await chromium.launch({ executablePath: '/opt/pw-browsers/chromium' });
  const ctx = await browser.newContext({ viewport: { width: 1300, height: 900 }, permissions: ['clipboard-read', 'clipboard-write'], ...(opt.ctx ?? {}) });
  const page = await ctx.newPage();
  const errs = [];
  page.on('pageerror', (e) => errs.push('PAGEERROR ' + e.message.slice(0, 300)));
  if (OLD) await page.route('http://old.test/**', async (r) => { const f = new URL(r.request().url()).pathname; await r.fulfill({ path: '/tmp/audit28/wt-v1/audit/v1/old' + f }); });
  if (opt.before) await opt.before(page);
  await page.goto(BASE + (opt.lazy ? '?lazy' : ''));
  await page.waitForFunction(() => window.ready === true, null, { timeout: 25000 });
  return { page, errs, close: () => ctx.close() };
}
export const done = () => browser?.close();
export const log = (...a) => console.log(`[${FW}]`, ...a.map((x) => (typeof x === 'string' ? x : JSON.stringify(x))));
export const cell = (page, r, k, id = 'g') => page.locator(`#${id} .ssg-body-cell[data-ssg-col-key="${k}"][data-row-index="${r}"], #${id} [data-row-index="${r}"] .ssg-body-cell[data-ssg-col-key="${k}"]`).first();
export const ms = (page, n) => page.waitForTimeout(n);