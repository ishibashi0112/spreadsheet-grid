// 極端な使い方: 保存の連打・払いながら押す・2 本指・0 件 / 1 件・列 1 本 / 60 本・10 万行
import { launch, open, sleep, R, diff } from './lib.mjs'
const b = await launch(); const r = new R('15'); const only = process.argv[2]
const part = async (n, o, f) => { if (only && only !== n) return; const s = await open(b, o); try { console.log('== ' + n); await f(s) } catch (e) { r.check(n + ' が最後まで', false, e.message.slice(0, 200)) } if (s.errors.length) r.check(n + ' の例外・警告 0', false, s.errors.slice(0, 3)); await s.context.close() }
const pos = async (s) => (await s.form())?.text.match(/(\d+) \/ (\d+)/)?.[0]
await part('連打', { query: 'vrow=0' }, async (s) => {
  const base = await s.rows(); await s.tapEl(s.card('送風機 01')); await sleep(500); await s.field('measure').fill('51')
  const bx = await s.page.locator('.ssg-card-form-main').boundingBox(); const p = { x: bx.x + bx.width / 2, y: bx.y + bx.height / 2 }
  for (let i = 0; i < 6; i++) { await s.send('touchStart', [p]); await sleep(15); await s.send('touchEnd', []); await sleep(45) } await sleep(700)
  console.log('  60ms ごとに 6 回', await pos(s), diff(base, await s.rows()), await s.log()); r.check('値は 1 回だけ・その行', diff(base, await s.rows()).join() === '2.measure: 23.7→51' && (await s.log()).rowsChange === 1)
})
await part('払いながら押す', { query: 'vrow=0' }, async (s) => {
  const base = await s.rows(); await s.tapEl(s.card('送風機 01')); await sleep(500); await s.field('measure').fill('52')
  const bx = await s.page.locator('.ssg-card-form-main').boundingBox(); const m = { x: bx.x + bx.width / 2, y: bx.y + bx.height / 2, id: 1 }
  await s.send('touchStart', [{ x: 60, y: 300, id: 0 }]); for (let i = 1; i <= 8; i++) { await s.send('touchMove', [{ x: 60 + i * 15, y: 300, id: 0 }]); await sleep(16) }
  await s.send('touchStart', [{ x: 180, y: 300, id: 0 }, m]); await sleep(60); await s.send('touchEnd', [{ x: 180, y: 300, id: 0 }]); await sleep(60); await s.shot('15-swipe-press')
  for (let i = 1; i <= 8; i++) { await s.send('touchMove', [{ x: 180 + i * 15, y: 300, id: 0 }]); await sleep(16) } await s.send('touchEnd', []); await sleep(700)
  console.log('  後', await pos(s), (await s.form())?.main, diff(base, await s.rows()), await s.page.evaluate(() => { const f = document.querySelector('.ssg-card-form'); return f && [getComputedStyle(f).transform, f.getBoundingClientRect().left, document.querySelector('[class*=card-ask]')?.textContent] })); await s.shot('15-swipe-after')
  r.check('値は入ったか残っているか', diff(base, await s.rows()).join() === '2.measure: 23.7→52' || (diff(base, await s.rows()).length === 0 && (await s.field('measure').inputValue()) === '52'))
  for (let i = 0; i < 4 && (await s.form()); i++) { const d = s.page.locator('.ssg-card-form button', { hasText: '変更を捨てる' }); if (await d.count()) await s.tapEl(d.last()); else await s.page.keyboard.press('Escape'); await sleep(400) } r.check('その後も一覧へ戻れる', !(await s.form()))
})
await part('2 本指', { query: 'vrow=0' }, async (s) => {
  const base = await s.rows(); await s.send('touchStart', [{ x: 100, y: 350, id: 0 }, { x: 250, y: 430, id: 1 }]); await sleep(50); await s.send('touchEnd', []); await sleep(500); console.log('  一覧で 2 本指のタップ', (await s.form())?.title ?? '一覧のまま'); if (await s.form()) { await s.page.keyboard.press('Escape'); await sleep(400) }
  await s.tapEl(s.card('送風機 01')); await sleep(500); const t = (await s.form()).title
  await s.send('touchStart', [{ x: 100, y: 200, id: 0 }, { x: 250, y: 420, id: 1 }]); for (let i = 1; i <= 10; i++) { await s.send('touchMove', [{ x: 100 + i * 12, y: 200, id: 0 }, { x: 250 + i * 12, y: 420, id: 1 }]); await sleep(16) } await s.send('touchEnd', []); await sleep(600)
  console.log('  編集画面で 2 本指で右へ', (await s.form())?.title ?? '一覧', await s.page.evaluate(() => { const f = document.querySelector('.ssg-card-form'); return f && [Math.round(f.getBoundingClientRect().left), visualViewport.scale] })); r.check('書かれない', diff(base, await s.rows()).length === 0)
})
await part('0 件', { query: 'rows=0' }, async (s) => { await s.shot('15-zero'); console.log('  ', await s.page.evaluate(() => document.querySelector('.ssg-root').innerText.replace(/\n/g, '|'))); console.log('   openCard(1)', await s.ev((a) => a.grid().openCard(1))); r.check('開かない', !(await s.form())) })
await part('1 件', { query: 'rows=1&vrow=0' }, async (s) => { const base = await s.rows(); await s.tapEl('.ssg-card'); await sleep(500); const f = await s.form(); console.log('  ', f.main, f.prev, await s.page.evaluate(() => document.querySelector('.ssg-card-form-previous')?.disabled)); await s.field('measure').fill('5'); console.log('  ', (await s.form()).main); await s.shot('15-one'); await s.main(); await sleep(400); r.check('保存して一覧へ', !(await s.form()) && diff(base, await s.rows()).length === 1, diff(base, await s.rows())) })
await part('列 1 本', { query: 'cols=one&vrow=0&fields=0' }, async (s) => { await s.shot('15-col1'); await s.tapEl('.ssg-card'); await sleep(500); console.log('  ', (await s.form()).text.replace(/\n/g, '|')); await s.shot('15-col1-form'); await s.field('name').fill('改'); await s.main(); await sleep(400); r.check('入る', (await s.rows())[0].name === '改') })
await part('列 60 本', { query: 'cols=wide&vrow=0&fields=0' }, async (s) => { await s.tapEl(s.card('送風機 01')); await sleep(700); console.log('  欄', await s.page.evaluate(() => document.querySelectorAll('.ssg-card-form label, .ssg-card-form [class*=field-label]').length)); await s.shot('15-col60'); const t0 = Date.now(); for (let i = 0; i < 5; i++) await s.main(); console.log('  次へ 5 回', Date.now() - t0, 'ms', await pos(s)) })
await part('10 万行', { query: 'rows=100000&vrow=0' }, async (s) => {
  console.log('  カード', await s.page.locator('.ssg-card').count()); await s.ev((a) => a.grid().scrollToBottom()); await sleep(800); const last = await s.page.evaluate(() => [...document.querySelectorAll('.ssg-card')].map((c) => +c.getAttribute('aria-rowindex')).sort((x, y) => y - x)[0]); r.check('末尾', last === 100000, last); await s.shot('15-100k')
  const at = await s.page.evaluate(() => { const c = [...document.querySelectorAll('.ssg-card')].find((x) => { const r = x.getBoundingClientRect(); return r.top > 330 && r.bottom < 600 }); const g = c.getBoundingClientRect(); return { y: g.top + 30, key: +c.dataset.rowKey } })
  await s.tap(180, at.y); await sleep(600); const f = await s.form(); console.log('  開いた', at.key, f?.title, await pos(s)); await s.field('measure').fill('7'); const t0 = Date.now(); await s.main(); console.log('  保存', Date.now() - t0, 'ms', await pos(s)); const v = await s.page.evaluate((k) => { const x = window.app.a.rows(); const y = x.filter((q) => q.measure === 7); return [x.find((q) => q.id === k).measure, y.length] }, at.key); r.check('その行', v[0] === 7, v)
  await s.page.keyboard.press('Escape'); await sleep(400); await s.ev((a) => a.grid().undo()); await sleep(500); r.check('元に戻す', (await s.log()).unsaved === 0, (await s.log()).unsaved)
})
r.end(); await b.close()