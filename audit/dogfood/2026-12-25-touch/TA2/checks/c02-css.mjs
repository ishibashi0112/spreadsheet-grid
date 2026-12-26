// 自分の button の CSS との共存(レイヤーの中 / 外、layer / base / plain の CSS)、ライトとダーク
import { chromium, devices, open, sleep, done, check } from './lib.mjs';
const b = await chromium.launch();
for (const [name, url, dev] of [['layer', '/?css=layer', 'iPhone 13'], ['base-dark', '/?css=base&dark', 'Pixel 7'], ['layer-strong', '/?css=layer&strong', 'iPhone 13'], ['plain-strong', '/?css=plain&strong', 'iPhone 13'], ['base-strong-dark', '/?css=base&strong&dark', 'iPhone 13']]) {
  const t = await open(b, devices[dev], url);
  const c = await t.cell('orders', 'J10004', '得意先'); await t.long(c.x, c.y); await sleep(500);
  await t.shot(`02-${name}-bar`);
  const info = await t.page.evaluate(() => { const b = document.querySelector('.ssg-touch-bar'); const i = b.querySelector('button'); const g = getComputedStyle(b), s = getComputedStyle(i); return { bar: { bg: g.backgroundColor, bf: g.backdropFilter, op: g.opacity }, item: { minH: s.minHeight, shadow: s.boxShadow, ls: s.letterSpacing, tt: s.textTransform, m: s.margin, bg: s.backgroundColor, color: s.color, fs: s.fontSize, fw: s.fontWeight, br: s.borderRadius, bd: s.border } }; });
  console.log(name, JSON.stringify(info));
  const bar = await t.bar(); console.log('bar w', bar.w, 'h', bar.h, 'x', bar.x, 'right', bar.x + bar.w);
  await t.press('bar', 'ほかの操作').catch((e) => console.log(String(e))); await sleep(500);
  await t.shot(`02-${name}-sheet`);
  const sh = await t.sheet(); if (sh) { const x = sh.items[0]; console.log('close', x.w, x.h); }
  await t.ctx.close();
}
await done(b);
