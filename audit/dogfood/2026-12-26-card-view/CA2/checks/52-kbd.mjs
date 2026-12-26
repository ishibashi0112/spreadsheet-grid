import { run, open, sleep, devices } from './lib.mjs'
await run('52-kbd', async (b, r) => {
  const pos = (p, key) => p.evaluate((k) => { const f = document.querySelector('.ssg-card-form').getBoundingClientRect(), a = document.querySelector(`[data-ssg-card-field="${k}"]`).getBoundingClientRect(), m = document.querySelector('.ssg-card-form-main').getBoundingClientRect(); return { form: [f.top, f.bottom].map(Math.round), field: [a.top, a.bottom].map(Math.round), main: Math.round(m.top), active: document.activeElement.dataset.ssgCardField } }, key)
  for (const mode of ['visualViewport', 'offsetTop つき', '画面そのもの']) for (const key of ['item', 'owner', 'note', 'spec']) {
    const S = await open(b, '?screen=quotes&view=cards', { device: devices['iPhone 13'] }); const p = S.page; await S.openCard(2)
    const loc = S.field(key); await loc.scrollIntoViewIfNeeded(); if (key !== 'owner') await S.tap(loc); else { await loc.focus() }
    const before = await pos(p, key); const H = 664 - 330
    if (mode === '画面そのもの') await p.setViewportSize({ width: 390, height: H })
    else await p.evaluate(([H, off]) => { const v = window.visualViewport; Object.defineProperty(v, 'height', { configurable: true, get: () => H }); if (off) Object.defineProperty(v, 'offsetTop', { configurable: true, get: () => off }); v.dispatchEvent(new Event('resize')); v.dispatchEvent(new Event('scroll')) }, [H, mode === 'offsetTop つき' ? 200 : 0])
    await sleep(500); const after = await pos(p, key); r.check(`${mode} ${key}: 欄が見えている`, after.field[1] <= after.main + 1 && after.field[0] >= after.form[0] + 40, { 前: before.field, 後: after })
    if (key === 'item') { await p.keyboard.type('x'); await sleep(200); console.log('     打った後', (await pos(p, key)).field); await S.shot('kbd-' + (mode[0] === 'v' ? 'v' : mode[0] === 'o' ? 'o' : 'w')) }
    await S.context.close()
  }
})