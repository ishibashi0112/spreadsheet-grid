import { createRequire } from 'node:module';
const require = createRequire('/home/user/spreadsheet-grid/package.json');
const { chromium } = require('playwright');

const BASE = process.env.BASE ?? 'http://localhost:4302';
const DELAY = Number(process.env.DELAY ?? 0); // 後から読む機能のチャンクを遅らせる ms
const browser = await chromium.launch();

async function openPage(path) {
  const context = await browser.newContext({ viewport: { width: 1280, height: 1000 } });
  const page = await context.newPage();
  const logs = [];
  page.on('console', (m) => logs.push(`[${m.type()}] ${m.text().slice(0, 400)}`));
  page.on('pageerror', (e) => logs.push(`[pageerror] ${e.message}`));
  const reqs = [];
  page.on('request', (r) => { if (r.resourceType() === 'script') reqs.push({ t: Date.now(), url: r.url() }); });
  if (DELAY) {
    // 最初の HTML が読む JS 以外(= 動的 import で後から読むチャンク)だけを遅らせる
    const html = await (await fetch(BASE + path)).text();
    const initial = new Set([...html.matchAll(/\/_next\/static\/[^"'\s]+?\.js/g)].map((m) => m[0]));
    await page.route(/\/_next\/static\/.*\.js(\?|$)/, async (route) => {
      const u = new URL(route.request().url());
      if (!initial.has(u.pathname)) {
        reqs.push({ t: Date.now(), url: 'DELAYED ' + u.pathname });
        await new Promise((r) => setTimeout(r, DELAY));
      }
      await route.continue();
    });
  }
  return { context, page, logs, reqs };
}

for (const path of (process.env.PAGES ?? '/plain,/features,/add-later').split(',')) {
  const { context, page, logs, reqs } = await openPage(path);
  const t0 = Date.now();
  await page.goto(BASE + path, { waitUntil: 'commit' });
  const samples = [];
  // 骨組みから表になるまでを 20ms ごとに見る
  for (let i = 0; i < 400; i += 1) {
    const s = await page.evaluate(() => ({
      loading: document.querySelectorAll('.ssg-root--loading').length,
      roots: document.querySelectorAll('.ssg-root').length,
      dataRows: document.querySelectorAll('[data-pane="center"].ssg-body-row:not(.ssg-body-row--placeholder)').length,
      placeholders: document.querySelectorAll('.ssg-body-row--placeholder').length,
      heights: [...document.querySelectorAll('.ssg-root')].map((r) => Math.round(r.getBoundingClientRect().height)).join(','),
      h2s: [...document.querySelectorAll('h2')].map((e) => Math.round(e.getBoundingClientRect().top)).join(','),
    })).catch(() => null);
    if (s) {
      const last = samples[samples.length - 1];
      if (!last || JSON.stringify(last.s) !== JSON.stringify(s)) samples.push({ t: Date.now() - t0, s });
      if (s.roots > 0 && s.loading === 0 && s.dataRows > 0 && i > 30) break;
    }
    await page.waitForTimeout(20);
  }
  await page.waitForTimeout(1500);
  const events = await page.evaluate(() => window.__events ?? []);
  const info = await page.evaluate(() => ({
    groupHeader: document.querySelectorAll('[data-ssg-col-group]').length,
    total: document.querySelectorAll('.ssg-total-row').length,
    pager: document.querySelectorAll('nav[aria-label], .ssg-pager').length,
    treeToggle: document.querySelectorAll('.ssg-tree-toggle').length,
    rootHeights: [...document.querySelectorAll('.ssg-root')].map((r) => Math.round(r.getBoundingClientRect().height)),
    activeCell: document.querySelectorAll('[aria-selected="true"]').length,
  }));
  console.log('=====', path);
  console.log('samples', JSON.stringify(samples));
  console.log('events', JSON.stringify(events));
  console.log('info', JSON.stringify(info));
  console.log('scripts', reqs.length, reqs.filter((r) => /lite|lazy|feature|DELAYED/i.test(r.url)).map((r) => r.url.replace(BASE, '')).slice(0, 40).join('\n  '));
  console.log('console:\n  ' + logs.join('\n  '));
  await page.screenshot({ path: `/tmp/dogfood-lazy/shot${path.replace(/\//g, '_')}${DELAY ? '_delay' : ''}.png`, fullPage: true });
  await context.close();
}
await browser.close();
