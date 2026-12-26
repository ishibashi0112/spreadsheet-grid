import { launch, open, sleep } from './lib.mjs'
const b = await launch()
for (const tab of ['east', 'west']) { const s = await open(b, { tab }); const P = tab === 'east' ? 'E' : 'W'; await sleep(1500); let c = await s.show(P + 3, 'counted'); await s.longPress(c.x, c.y); await s.pressBar('ほかの操作'); await sleep(400); await s.pressSheet('コピー'); c = await s.show(P + 5, 'counted'); await s.tap(c.x, c.y); await sleep(500); await s.doubleTap(c.x, c.y); await s.page.keyboard.type('3'); await s.page.keyboard.press('Enter'); await sleep(300); await s.page.getByRole('button', { name: '棚の外' }).tap(); await sleep(800); console.log('dev', tab, 'console:', s.errors.length ? [...new Set(s.errors)].join('\n   ') : 'なし'); await s.context.close() }
await b.close()
