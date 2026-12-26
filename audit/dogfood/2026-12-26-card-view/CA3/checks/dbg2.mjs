import { launch, open, sleep } from './lib.mjs'
const b = await launch()
for (const v of ['cards', 'table']) {
  const s = await open(b, { query: 'view=' + v })
  console.log(v, await s.page.evaluate(() => { const i = [...document.querySelectorAll('.ssg-root input')].find((x) => x.placeholder); const o = (p) => { const c = getComputedStyle(i, p); return { color: c.color, op: c.opacity, fs: c.fontSize } }; return { ph: i.placeholder, input: o(), placeholder: o('::placeholder'), cls: i.className } }))
  await s.context.close()
  for (const w of [320, 340, 360]) {
    const t = await open(b, { query: 'view=' + v, viewport: { width: w, height: 640 } })
    const btn = t.page.locator('.ssg-root button', { hasText: /絞り込み|フィルター|列/ }).filter({ visible: true })
    const names = await t.page.locator('.ssg-root button').evaluateAll((x) => x.filter((e) => !e.closest('.ssg-card') && !e.closest('[role=columnheader]')).map((e) => e.getAttribute('aria-label') || e.textContent))
    const target = t.page.locator('.ssg-root button').filter({ hasText: /絞り込み/ }).first()
    if (await target.count()) await t.tapEl(target); else console.log(w, names)
    if (v === 'table') await t.ev((a) => { const g = a.grid(); g.openToolPanel?.() })
    await sleep(600)
    console.log(v, w, await t.page.evaluate(() => { const p = [...document.querySelectorAll('[role=dialog]')].find((x) => x.getBoundingClientRect().width); if (!p) return null; const r = p.getBoundingClientRect(); return { cls: p.className, l: r.left, r: r.right, w: r.width, st: p.getAttribute('style') } }))
    await t.shot('dbg2-' + v + w)
    await t.context.close()
  }
}
// ja の日時
for (const w of [320, 360, 390]) { const { devices } = await import('./lib.mjs'); const { defaultBrowserType, ...d } = devices['iPhone 13']; const c = await b.newContext({ ...d, viewport: { width: w, height: 640 }, locale: 'ja-JP' }); const p = await c.newPage(); await p.goto('http://localhost:7231/?view=cards'); await sleep(1500); await p.locator('.ssg-card', { hasText: '送風機 01' }).first().tap(); await sleep(700); console.log(w, await p.evaluate(() => { const i = document.querySelector('[data-ssg-card-field=checkedAt]'); return [i.clientWidth, i.scrollWidth, getComputedStyle(i).fontSize] })); await p.screenshot({ path: '/tmp/dog2100/CA3/shots/dbg2-ja' + w + '.png' }); await c.close() }
await b.close()