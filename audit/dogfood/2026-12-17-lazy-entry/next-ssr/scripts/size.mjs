import { createRequire } from 'node:module';
import zlib from 'node:zlib';
const require = createRequire('/home/user/spreadsheet-grid/package.json');
const { chromium } = require('playwright');
const BASE = process.env.BASE ?? 'http://localhost:4302';
const browser = await chromium.launch();
const res = {};
for (const path of (process.env.PAGES ?? '/,/plain,/features,/add-later').split(',')) {
  const page = await browser.newPage();
  const html = await (await fetch(BASE + path)).text();
  const initial = new Set([...html.matchAll(/\/_next\/static\/[^"'\s]+?\.js/g)].map((m) => m[0]));
  const files = new Map();
  page.on('response', async (r) => {
    const u = new URL(r.url());
    if (!u.pathname.endsWith('.js')) return;
    try {
      const body = await r.body();
      files.set(u.pathname, { raw: body.length, gz: zlib.gzipSync(body, { level: 9 }).length, initial: initial.has(u.pathname) });
    } catch {}
  });
  await page.goto(BASE + path, { waitUntil: 'networkidle' });
  await page.waitForTimeout(1500);
  const sum = (f) => [...files.values()].filter(f).reduce((a, b) => a + b.gz, 0) / 1024;
  res[path] = { initialGz: sum((x) => x.initial).toFixed(1), dynamicGz: sum((x) => !x.initial).toFixed(1), totalGz: sum(() => true).toFixed(1), files: files.size, dynamic: [...files].filter(([, v]) => !v.initial).map(([k, v]) => `${k.split('/').pop()}:${(v.gz / 1024).toFixed(1)}`) };
  await page.close();
}
console.log(JSON.stringify(res, null, 1));
await browser.close();
