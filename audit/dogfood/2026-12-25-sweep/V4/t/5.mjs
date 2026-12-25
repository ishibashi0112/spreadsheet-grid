import { open, done, w, ck, cell, ev, clr } from './lib.mjs'
const rows = (p, id) => p.evaluate((i) => window.__r[i].map((r) => ({ ...r })), id)
for (const kind of ['activity', 'hide', 'suspense', 'cvh']) for (const [col, txt, how] of [['name', 'KEEP', 'dbl'], ['qty', '77', 'type'], ['date', '2026-01-02', 'type'], ['tags', '種B', 'type'], ['time', '1015', 'type']]) {
  const p = await open(kind + '&strict=1'); await w(p, 700)
  if (how === 'dbl') await cell(p, 'a2', col).dblclick(); else await cell(p, 'a2', col).click(); await p.keyboard.type(txt); await w(p, 300)
  await p.evaluate((k) => k === 'suspense' ? window.__suspend() : window.__on(false), kind); await w(p, 300); const mid = (await rows(p, 'a'))[2][col]; const e1 = await p.locator('.ssg-cell-editor').count(); await p.evaluate((k) => k === 'suspense' ? window.__resume() : window.__on(true), kind); await w(p, 400)
  const e2 = await p.locator('.ssg-cell-editor').count(); const val = await p.locator('.ssg-cell-editor input').first().inputValue().catch(() => null); const act = await p.evaluate(() => document.activeElement.className.toString().slice(0, 40))
  if (e2) { await p.keyboard.press('Enter'); await w(p, 200) }
  console.log(kind, col, '間', JSON.stringify(mid), e1, '後', e2, val, act, '最後', JSON.stringify((await rows(p, 'a'))[2][col]), p.errs)
  await p.context().close()
}
// rows while hidden; undo; scroll
for (const kind of ['hide', 'suspense', 'cvh', 'activity']) {
  const p = await open(kind + '&strict=1'); await w(p, 700); const off = () => p.evaluate((k) => k === 'suspense' ? window.__suspend() : window.__on(false), kind), on = () => p.evaluate((k) => k === 'suspense' ? window.__resume() : window.__on(true), kind)
  const inf = () => p.evaluate(() => { const c = document.querySelector('.ssg-scroll-container'); const cr = c.getBoundingClientRect(); const el = document.elementFromPoint(cr.x + 200, cr.y + 60); return { top: c.scrollTop, left: c.scrollLeft, key: el?.closest('[data-row-key]')?.dataset.rowKey ?? el?.className, rows: new Set([...document.querySelectorAll('.ssg-body-row')].map((r) => r.dataset.rowKey)).size } })
  await p.evaluate(() => { const c = document.querySelector('.ssg-scroll-container'); c.scrollTop = 7200 }); await w(p, 200); const b = await inf(); await off(); await w(p, 300); await on(); await w(p, 400); const a = await inf(); ck(kind + ' スクロール', b.key === a.key, [b, a])
  await off(); await w(p, 200); await p.evaluate(() => window.__set.a((x) => x.slice(0, 3))); await w(p, 200); await on(); await w(p, 400); const c = await inf(); ck(kind + ' 隠した間に減る', c.rows === 3 && c.top === 0, c)
  await off(); await w(p, 200); await p.evaluate(() => window.__set.a(window.__mk(2000, 'z'))); await p.evaluate(() => window.__h.a?.scrollToRow?.(1500)); await w(p, 200); await on(); await w(p, 400); ck(kind + ' 隠した間に増えて scrollToRow', true, await inf())
  await p.evaluate(() => window.__h.a.scrollToRow(1500)); await w(p, 300); console.log('   見えてから', JSON.stringify(await inf()), p.errs); await p.context().close()
}
await done()