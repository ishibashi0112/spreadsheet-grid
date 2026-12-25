import { open, done, w, ck, cell } from './lib.mjs'
const rows = (p, id) => p.evaluate((i) => window.__r[i].map((r) => r.qty), id)
for (const s of ['basic', 'scale&v=0.8', 'scale&z=0.8', 'scale&v=0.5', 'scale&v=1.5', 'scale&z=1.5', 'scale&v=1.25']) {
  const p = await open(s + '&strict=0'); await w(p, 700); const res = []
  for (const [from, to] of [[1, 3], [1, 4], [3, 5], [0, 5]]) {
    await cell(p, 'a' + from, 'qty').click(); await w(p, 150); const f = await p.locator('.ssg-fill-handle').first().boundingBox(), t = await cell(p, 'a' + to, 'qty').boundingBox(); await p.mouse.move(f.x + f.width / 2, f.y + f.height / 2); await p.mouse.down(); await p.mouse.move(t.x + t.width / 2, t.y + t.height / 2, { steps: 5 }); const st = await p.evaluate(() => document.querySelector('.ssg-scroll-container').scrollTop); await p.mouse.up(); await w(p, 200); const r = await rows(p, 'a'); const last = r.findIndex((v, i) => i > from && v !== r[from]) - 1; res.push(`${from}→${to}: ${last}${st ? ' scroll' + st : ''}${last === to ? '' : ' ★'}`); await p.keyboard.press('Escape'); await p.keyboard.press('Control+z'); await w(p, 150)
  }
  console.log(s, res.join(' / ')); await p.context().close()
}
await done()