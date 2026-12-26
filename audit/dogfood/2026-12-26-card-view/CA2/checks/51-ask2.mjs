import { run, open, sleep, devices } from './lib.mjs'
await run('51-ask2', async (b, r) => {
  for (const [name, steps] of [['色→材料→戻る→一覧', ['color', 'material', 'back', 'back']], ['材料→戻る→一覧', ['material', 'back', 'back']], ['色→一覧', ['color', 'back']], ['色→備考→一覧', ['color', 'note', 'back']]]) for (const dirty of [true, false]) {
    const S = await open(b, '?screen=quotes&view=cards', { device: devices['Pixel 7'] }); const p = S.page; await S.openCard(2)
    if (dirty) { await S.tap(S.field('qty')); await p.keyboard.press('Control+a'); await p.keyboard.type('5') }
    for (const s of steps) { if (s === 'back') { const n = await p.locator('.ssg-card-form-back').count(); const x = p.locator('.ssg-card-form-back').nth(n - 1); const bb = await x.boundingBox(); await S.tapXY(bb.x + bb.width / 2, bb.y + bb.height / 2) } else await S.tap(S.field(s)); await sleep(450); console.log('   ', s, 'panel', await p.evaluate(() => [...document.querySelectorAll('[data-ssg-card-panel]')].map((e) => e.dataset.ssgCardPanel + ':' + (e.getAttribute('aria-label') ?? ''))), 'form', await S.form().count(), 'ask', await p.getByRole('button', { name: '続けて直す' }).count()) }
    const ask = await p.getByRole('button', { name: '続けて直す' }).count(), form = await S.form().count()
    r.check(`${name} 変更${dirty}`, dirty ? ask === 1 : form === 0, { ask, form }); await S.context.close()
  }
})