// PC(1280、マウスとキーボードだけ)でカードを一周。node 09-pc.mjs [query]
import { launch, open, sleep, R, diff } from './lib.mjs'
const q = process.argv[2] ?? ''
const b = await launch(); const r = new R('09-pc ' + q)
const s = await open(b, { device: null, viewport: { width: 1280, height: 800 }, query: 'view=cards&' + q })
const k = async (x) => { await s.page.keyboard.press(x); await sleep(180) }
const foc = () => s.page.evaluate(() => { const e = document.activeElement; const ad = e.getAttribute('aria-activedescendant'); const ac = document.querySelector('.ssg-card--active, [data-ssg-active-card]'); const A = e.classList.contains('ssg-shell') ? ' ad=' + (ad ? document.getElementById(ad)?.className + ' ' + document.getElementById(ad)?.closest('.ssg-card')?.getAttribute('aria-rowindex') : null) + ' active=' + (ac?.getAttribute('aria-rowindex') ?? null) : ''; return A || `${e.tagName.toLowerCase()}.${(e.className || '').toString().split(' ')[0]} ${e.getAttribute('aria-label') || e.labels?.[0]?.textContent || e.textContent.slice(0, 20)}` })
await s.shot('09-list')
const base = await s.rows()
// Tab で一覧へ
await s.page.locator('.ssg-bar-input').click(); const path = []
for (let i = 0; i < 6; i++) { await k('Tab'); path.push(await foc()) }
console.log('  Tab の順', path)
console.log('  一覧の役割', await s.page.evaluate(() => { const g = document.querySelector('.ssg-root'); const l = document.querySelector('[role=grid],[role=treegrid],[role=list]'); return { role: l?.getAttribute('role'), label: l?.getAttribute('aria-label'), count: l?.getAttribute('aria-rowcount'), card: document.querySelector('.ssg-card').outerHTML.slice(0, 500) } }))
await s.page.evaluate(() => { const c = document.querySelector('.ssg-card'); }); 
await s.page.locator('.ssg-shell').first().focus(); await s.shot('09-focus')
await k('ArrowDown'); console.log('  ↓', await foc()); await k('ArrowDown'); console.log('  ↓', await foc()); await k('PageDown'); console.log('  PageDown', await foc()); await k('Control+Home'); console.log('  Ctrl+Home', await foc()); await k('End'); console.log('  End', await foc()); await k('Control+End'); console.log('  Ctrl+End', await foc()); await k('Control+Home')
await k('ArrowDown'); const at = await foc(); await k('Enter'); await sleep(400)
r.check('Enter で開く', !!(await s.form()), [at, (await s.form())?.title])
await s.shot('09-form')
console.log('  開いた時の場所', await foc())
const order = []; for (let i = 0; i < 22; i++) { await k('Tab'); order.push(await foc()) }
console.log('  Tab の回り', order)
r.check('Tab が編集画面から出ない', order.every((x) => !/ssg-bar|body/.test(x)))
const title = (await s.form()).title
await s.field('measure').focus(); await k('Control+A'); await s.page.keyboard.type('41.5'); await k('Control+Enter'); await sleep(400)
r.check('Ctrl+Enter で保存して次へ', (await s.form())?.title !== title, [title, (await s.form())?.title])
r.check('入った', diff(base, await s.rows()).length === 1, diff(base, await s.rows()))
console.log('  次へ進んだ後の場所', await foc())
await s.field('measure').focus(); await k('Control+A'); await s.page.keyboard.type('42.5'); await k('Escape'); await sleep(300)
await s.shot('09-ask'); console.log('  Esc の確かめ', await foc(), (await s.form())?.text.slice(-60))
await k('Escape'); await sleep(200); r.check('もう一度 Esc は続けて直す', (await s.field('measure').inputValue()) === '42.5'); 
await k('Escape'); await sleep(200); const asks = []; for (let i = 0; i < 4; i++) { asks.push(await foc()); await k('Tab') } console.log('  確かめの Tab', asks)
await s.page.locator('.ssg-card-form button', { hasText: '変更を捨てる' }).last().focus(); await k('Enter'); await sleep(500)
r.check('捨てて一覧', !(await s.form()), await foc())
r.check('捨てた値は入らない', diff(base, await s.rows()).length === 1)
await k('Control+z'); await sleep(300); r.check('Ctrl+Z', diff(base, await s.rows()).length === 0, await foc()); await k('Control+y'); await sleep(300); r.check('Ctrl+Y', diff(base, await s.rows()).length === 1)
await k('Space'); await sleep(400); console.log('  Space', (await s.form())?.title ?? '開かない'); if (await s.form()) { await k('Escape'); await sleep(300) }
await k('F2'); await sleep(400); console.log('  F2', (await s.form())?.title ?? '開かない'); if (await s.form()) { await k('Escape'); await sleep(300) }
await k('Delete'); await sleep(200); r.check('Delete で消えない', diff(base, await s.rows()).length === 1, diff(base, await s.rows()))
await s.page.keyboard.type('abc'); await sleep(200); r.check('文字を打っても書かれない', diff(base, await s.rows()).length === 1, [(await s.form())?.title ?? '一覧', await foc()])
if (await s.form()) { await k('Escape') }
await k('Control+f'); await sleep(400); console.log('  Ctrl+F', await foc()); await s.shot('09-find'); await k('Escape')
// select を開く・選ぶ画面をキーボードだけで
await s.page.locator('.ssg-card').nth(2).click(); await sleep(400); await s.field('staff').focus(); await k('Enter'); await sleep(400); console.log('  選ぶ画面', await foc()); await s.shot('09-picker')
await s.page.keyboard.type('田中'); await sleep(200); await k('Enter'); await sleep(200); console.log('  田中 Enter 後', await foc(), (await s.form()).text.replace(/\n/g, '|').slice(0, 150)); await k('Escape'); await sleep(300); console.log('  Esc 後', await foc(), await s.field('staff').textContent())
await k('Control+Enter'); await sleep(400); console.log('  結果', diff(base, await s.rows()))
r.end(s); await b.close()