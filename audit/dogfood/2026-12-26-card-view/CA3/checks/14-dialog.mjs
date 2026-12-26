// <dialog> の中の表・同じ画面に表 2 つ・長い文字・値がオブジェクトの列
import { launch, open, sleep, R } from './lib.mjs'
const q = process.argv[2] ?? ''; const b = await launch(); const r = new R('14 ' + q)
const s = await open(b, { s: 'c', query: q }); await s.shot('14-two')
const rows = () => s.page.evaluate(() => JSON.parse(JSON.stringify(window.app.c.rows())))
const base = await rows(); const dif = async () => { const n = await rows(); const o = []; for (const k of Object.keys(n)) n[k].forEach((x, i) => { for (const c of Object.keys(x)) if (JSON.stringify(x[c]) !== JSON.stringify(base[k][i][c])) o.push(`${k}.${x.id}.${c}=${JSON.stringify(x[c]).slice(0, 40)}`) }); return o }
// 表 2 つ
await s.tapEl(s.card('右 2')); await sleep(500); await s.shot('14-right-form'); await s.field('qty').fill('88'); await s.main(); await sleep(300); await s.page.keyboard.press('Escape'); await sleep(500)
r.check('右の表だけに入る', JSON.stringify(await dif()) === '["right.2.qty=88"]', await dif())
// 2 つ同時に開けるか
await s.page.evaluate(() => { window.app.c.g.left.openCard(3); window.app.c.g.right.openCard(4) }); await sleep(700)
console.log('  2 つ同時に openCard → 編集画面の数', await s.page.evaluate(() => [...document.querySelectorAll('.ssg-card-form')].map((x) => x.querySelector('.ssg-card-form-title')?.textContent))); await s.shot('14-both')
for (let i = 0; i < 3 && (await s.form()); i++) { await s.page.keyboard.press('Escape'); await sleep(400) } r.check('Esc で両方閉じる', !(await s.form()))
// 長い文字
await s.tapEl(s.page.locator('.ssg-card').first()); await sleep(500); await s.shot('14-long'); console.log('  はみ出し', await s.page.evaluate(() => { const f = document.querySelector('.ssg-card-form'); return [f.scrollWidth, f.clientWidth, [...f.querySelectorAll('*')].filter((e) => e.getBoundingClientRect().right > innerWidth + 1).length] }))
console.log('  オブジェクトの欄', await s.page.evaluate(() => { const e = document.querySelector('.ssg-card-form [data-ssg-card-field=ref]'); return e ? [e.tagName, e.value, e.readOnly, e.disabled] : '欄なし(値だけ)' }))
await s.page.keyboard.press('Escape'); await sleep(400)
// ダイアログ
await s.tapEl(s.page.locator('.screen-tools button', { hasText: '部品を開く' })); await sleep(900); await s.shot('14-dialog')
await s.tapEl(s.page.locator('dialog .ssg-card', { hasText: '中 2' }).first()); await sleep(600); await s.shot('14-dialog-form')
console.log('  編集画面の親', await s.page.evaluate(() => { const f = document.querySelector('.ssg-card-form'); const g = f?.getBoundingClientRect(); return [!!f?.closest('dialog'), g && [g.left, g.top, g.width, g.height].map(Math.round)] }))
const vis = await s.page.evaluate(() => { const m = document.querySelector('.ssg-card-form-main').getBoundingClientRect(); const e = document.elementFromPoint(m.left + m.width / 2, m.top + m.height / 2); return !!e?.closest('.ssg-card-form-main') }); r.check('ダイアログの中で押せる', vis)
await s.field('qty').fill('55'); await s.tapEl(s.field('staff')); await sleep(500); await s.shot('14-dialog-picker')
await s.tapEl(s.page.locator('.ssg-card-form [role=option]', { hasText: '馬場' })); await s.page.keyboard.press('Escape'); await sleep(400)
r.check('選ぶ画面の Esc でダイアログは閉じない', await s.page.evaluate(() => document.querySelector('dialog').open), (await s.form())?.main)
await s.main(); await sleep(400); r.check('ダイアログの表に入る', (await dif()).filter((x) => x.startsWith('inner')).join() === 'inner.2.qty=55,inner.2.staff=["b"]', await dif())
await s.field('qty').fill('66'); await s.page.keyboard.press('Escape'); await sleep(400); console.log('  直しかけで Esc', await s.page.evaluate(() => [document.querySelector('dialog').open, !!document.querySelector('.ssg-card-form'), document.querySelector('[class*=card-ask]')?.textContent])); await s.shot('14-dialog-ask')
await s.tapEl(s.page.locator('.ssg-card-form button', { hasText: '変更を捨てる' }).last()); await sleep(500); r.check('捨てて、ダイアログは開いたまま一覧', await s.page.evaluate(() => document.querySelector('dialog').open && !document.querySelector('.ssg-card-form')))
await s.page.keyboard.press('Escape'); await sleep(400); r.check('一覧の Esc でダイアログが閉じる', !(await s.page.evaluate(() => document.querySelector('dialog').open)), await s.page.evaluate(() => window.app.c.closed()))
console.log('  差', await dif()); r.end(s); await b.close()