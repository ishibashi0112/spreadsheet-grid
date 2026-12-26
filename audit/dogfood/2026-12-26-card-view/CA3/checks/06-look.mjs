// 見た目: node 06-look.mjs <名前> <query> [viewport 幅x高さ] [dark]
import { launch, open, sleep, SHOTS } from './lib.mjs'
const [, , name = 'plain', query = '', vp] = process.argv
const b = await launch()
const viewport = vp ? { width: +vp.split('x')[0], height: +vp.split('x')[1] } : undefined
const s = await open(b, { query, viewport })
const n = (x) => `06-${name}-${x}`
await s.shot(n('list'))
// 絞り込みの画面
const fb = s.page.locator('.ssg-root button', { hasText: /絞り込み|並び/ })
console.log('bar buttons', await s.page.locator('.ssg-root button').evaluateAll((x) => x.filter((e) => !e.closest('.ssg-card')).map((e) => (e.getAttribute('aria-label') || e.textContent) + ' ' + Math.round(e.getBoundingClientRect().width) + 'x' + Math.round(e.getBoundingClientRect().height))))
if (await fb.count()) { await s.tapEl(fb.first()); await sleep(500); await s.shot(n('panel')); await s.page.keyboard.press('Escape'); await sleep(400) }
await s.tapEl(s.card('送風機 01')); await sleep(500); await s.shot(n('form'))
// 選ぶ画面
const st = s.field('place'); await s.tapEl(st); await sleep(500); await s.shot(n('picker')); 
await s.page.keyboard.press('Escape'); await sleep(400)
console.log('form after esc', (await s.form())?.title)
// 上へ
await s.page.evaluate(() => { const b = document.querySelector('.ssg-card-form-body'); if (b) b.scrollTop = 0 })
const m = s.field('measure'); await m.fill('999'); await m.blur(); await sleep(200)
await s.main(); await s.shot(n('error'))
await m.fill('12.5'); await sleep(100); await s.prev(); await sleep(300); await s.shot(n('confirm'))
// はみ出し
console.log('overflow', await s.page.evaluate(() => { const o = []; const w = innerWidth; for (const e of document.querySelectorAll('.ssg-card-form *, [class*=ssg-card-ask] *')) { const r = e.getBoundingClientRect(); if (r.width && (r.right > w + 1 || r.left < -1)) o.push(e.className + ' ' + Math.round(r.left) + '-' + Math.round(r.right)) } return { o: o.slice(0, 10), sw: document.documentElement.scrollWidth, w } }))
console.log([...new Set(s.errors)])
await b.close()