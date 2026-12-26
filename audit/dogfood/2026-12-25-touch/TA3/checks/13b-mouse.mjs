// 13 と同じことをマウスの右クリックで(touch なし)
import { launch, open, shot, cellAt, done, sel, sleep, rows, diff } from './lib.mjs'
const b = await launch()
for (const act of ['内容を消す', 'ぜんぶ休みにする']) {
  const { page, ctx } = await open(`tab=shift&span=none&touch=0`, { device: 'Desktop Chrome', viewport: { width: 1000, height: 800 } })
  const a = await cellAt(page, 4, 'd4'), c = await cellAt(page, 5, 'd4'); await page.mouse.move(a.x, a.y); await page.mouse.down(); await page.mouse.move(c.x, c.y, { steps: 4 }); await page.mouse.up(); const s0 = await sel(page)
  await page.mouse.click(a.x, a.y, { button: 'right' }); await sleep(300); await page.evaluate(() => window.__t.shift.setRows((r) => [{ ...r[0], id: 900, name: '新人' }, ...r])); await sleep(600); const r0 = await rows(page); await shot(page, 'mouse-shift')
  const it = page.locator('[role=menuitem]', { hasText: act }).first(); const vis = await it.isVisible().catch(() => false); if (vis) await it.click(); await sleep(400)
  console.log(act, s0, '枠', await page.evaluate(() => { const g = window.__t.shift.grid(); const s = g.getSelection().range; return [g.getRowKey(s.start.row), g.getRowKey(s.end.row)] }), 'メニュー', vis, diff(r0, await rows(page))); await ctx.close()
}
await done(b)
