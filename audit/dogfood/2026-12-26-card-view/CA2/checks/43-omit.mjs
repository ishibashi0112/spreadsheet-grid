import { run, open, sleep } from './lib.mjs'
await run('43-omit', async (b, r) => {
  for (const o of ['', 'cardView', 'selectSearch', 'multiSelect', 'dateTimeEditors', 'rowEdit', 'changeTracking', 'toolPanel', 'filtering', 'grouping', 'cardView,rowEdit,multiSelect']) {
    const S = await open(b, `?screen=quotes&view=cards&validateRow${o ? '&omit=' + o : ''}`); const p = S.page
    const cards = await p.locator('.ssg-card').count(); console.log(`\n== omit=${o || 'なし'} カード ${cards} / 見出し ${await p.locator('[data-ssg-col-key]').count()}`)
    if (cards) { await S.openCard(2).catch((e) => console.log('開かない')); for (const f of ['tags', 'material', 'dueDate', 'spec']) console.log('  ', f, await S.field(f).evaluateAll((es) => es.map((e) => e.tagName + (e.type ? ':' + e.type : ''))).catch(() => '')); if (/tags|multi/i.test(o)) { await S.tap(S.field('tags')).catch(() => console.log('押せない')); await sleep(400) } }
    await S.shot('o-' + (o || 'none').replace(/,/g, '_')); for (const e of S.errors) console.log('  ', e.slice(0, 700)); await S.context.close()
  }
})