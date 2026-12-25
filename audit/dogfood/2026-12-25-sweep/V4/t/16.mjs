import { open, w, done, cell } from './lib.mjs'
const p = await open('activity&strict=0'); await w(p, 1000)
const st = () => p.evaluate(() => [...document.querySelectorAll('.ssg-menu-panel')].filter((e) => getComputedStyle(e).display !== 'none').length)
for (const how of ['直接', 'クリック相当(flushSync)', '遷移']) { const out = []
  for (let i = 0; i < 6; i++) {
    await cell(p, 'a2', 'name').click(); await p.keyboard.press('Alt+ArrowDown'); await w(p, 300); if (!(await st())) { out.push('x'); continue }
    await p.evaluate((h) => { const f = () => window.__on(false); h === '直接' ? f() : h === '遷移' ? window.startTransition(f) : window.flushSync(f) }, how); await w(p, 300); await p.evaluate(() => window.__on(true)); await w(p, 300)
    await p.keyboard.press('Escape'); await w(p, 150); const s = await st(); out.push(s ? '残る' : '閉じる'); if (s) { await p.locator('.ssg-menu-close-btn').first().click(); await w(p, 150) }
  }
  console.log(how, out.join(' ')) }
await done()