import { createRequire } from 'node:module';
const require = createRequire('/home/user/spreadsheet-grid/package.json');
const { chromium } = require('playwright');
const BASE = process.env.BASE ?? 'http://localhost:4302';
const browser = await chromium.launch();
for (const path of (process.env.PAGES ?? '/plain,/add-later,/features').split(',')) {
  const page = await browser.newPage({ viewport: { width: 1280, height: 1000 } });
  // JS をすべて 1.5 秒遅らせて、サーバーの HTML だけの形を測る
  await page.route(/\/_next\/static\/.*\.js(\?|$)/, async (route) => { await new Promise((r) => setTimeout(r, 1500)); await route.continue(); });
  const measure = () => page.evaluate(() => [...document.querySelectorAll('.ssg-root')].map((r) => {
    const q = (s) => [...r.querySelectorAll(s)].map((e) => Math.round(e.getBoundingClientRect().height)).join('/');
    return { root: Math.round(r.getBoundingClientRect().height), top: q('.ssg-bar--top'), scroll: q('.ssg-scroll-container'), bottom: q('.ssg-bar--bottom'), rows: r.querySelectorAll('[role=row]').length };
  }));
  await page.goto(BASE + path, { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(400);
  const ssr = await measure();
  await page.waitForTimeout(4000);
  const fin = await measure();
  console.log(path, 'ssr', JSON.stringify(ssr), '\n   final', JSON.stringify(fin));
  await page.close();
}
await browser.close();
