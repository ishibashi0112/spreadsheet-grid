// 指で 探す・絞り込む → 開く → 直す → 保存 → 表へ切り替え → 戻る。node 10-touch-find.mjs [query] [viewport]
import { launch, open, sleep, R, diff, devices } from './lib.mjs'
const q = process.argv[2] ?? ''; const vp = process.argv[3]
const b = await launch(); const r = new R('10 ' + q + ' ' + (vp ?? ''))
const s = await open(b, { query: q, viewport: vp ? { width: +vp.split('x')[0], height: +vp.split('x')[1] } : undefined })
const tag = (q + (vp ?? '')).replace(/[^a-z0-9]/gi, '')
const base = await s.rows()
const count = () => s.page.evaluate(() => document.querySelector('.ssg-root').innerText.match(/行 [\d, /]+/)?.[0])
await s.tapEl('.ssg-bar-input'); await s.page.keyboard.insertText('ポンプ'); await sleep(600)
console.log('  検索', await count()); const c1 = await count()
// 絞り込み(列フィルター: 状態 = 要修理)
await s.tapEl(s.page.locator('.ssg-root button', { hasText: '絞り込み' })); await sleep(500)
await s.page.locator('.ssg-toolpanel select').first().selectOption({ label: '状態' }); await sleep(600); await s.shot('10-filter' + tag)
console.log('  フィルターの画面', await s.page.evaluate(() => [...document.querySelectorAll('.ssg-popover')].filter((x) => x.getBoundingClientRect().width).map((x) => x.innerText.replace(/\n/g, '|').slice(0, 200))))
const opt = s.page.locator('.ssg-popover label, .ssg-popover [role=option], .ssg-popover [role=checkbox], .ssg-popover [role=treeitem]', { hasText: '要修理' }).filter({ visible: true })
if (await opt.count()) { await s.tapEl(opt.first()); await sleep(300) }
const apply = s.page.locator('.ssg-popover button', { hasText: /^適用/ }).filter({ visible: true }); if (await apply.count()) { await s.tapEl(apply.first()); await sleep(400) }
await s.shot('10-filter2' + tag)
for (let i = 0; i < 3 && await s.page.locator('.ssg-popover').filter({ visible: true }).count(); i++) { await s.page.keyboard.press('Escape'); await sleep(300) }
console.log('  絞り込み後', await count(), await s.page.locator('.ssg-root button', { hasText: '絞り込み' }).textContent()); await s.shot('10-filtered' + tag)
const titles = () => s.page.locator('.ssg-card-title').allTextContents()
const t0 = await titles(); console.log('  カード', t0.slice(0, 5))
await s.tapEl(s.card(t0[0])); await sleep(500); const f = await s.form(); console.log('  開いた', f?.title, f?.text.slice(0, 20).replace(/\n/g, '|'))
r.check('絞った中の番号', /1 \/ \d+/.test(f?.text ?? ''), f?.text.match(/\d+ \/ \d+/)?.[0])
const total = Number(f.text.match(/\/ (\d+)/)[1])
const id = base.find((x) => x.name === f.title).id
await s.field('measure').fill('77'); await s.field('note').fill('指で直した'); await s.field('status').selectOption({ label: '良好' }); await s.main(); await sleep(400)
const f2 = await s.form(); console.log('  保存して次へ', f2?.title, f2?.text.match(/\d+ \/ \d+/)?.[0])
r.check('絞り込みから外れる保存でも次の行へ', f2?.title === t0[1], [t0[1], f2?.title])
let d = diff(base, await s.rows()); r.check('その行だけ', d.every((x) => x.startsWith(id + '.')) && d.length === 3, d)
// 表へ
const sel = await s.page.locator('.ssg-card-form').count(); await s.page.keyboard.press('Escape'); await sleep(500)
r.check('一覧へ', !(await s.form())); r.check('件数が 1 減る', (await count())?.includes(String(total - 1)), await count())
await s.tapEl(s.page.locator('.seg button', { hasText: '表' })); await sleep(700)
r.check('表でも同じ絞り込み', (await count())?.includes(String(total - 1)), await count()); await s.shot('10-table' + tag)
const act = await s.ev((a) => a.grid().getActiveCell?.() ?? null); console.log('  表のアクティブセル', act)
await s.tapEl(s.page.locator('.seg button', { hasText: 'カード' })); await sleep(600); r.check('カードへ戻して同じ', JSON.stringify(await titles()) === JSON.stringify(t0.slice(1)) || (await count())?.includes(String(total - 1)), await count())
await s.tapEl(s.page.locator('.screen-tools button', { hasText: '元に戻す' })); await sleep(500); r.check('元に戻す', diff(base, await s.rows()).length === 0); console.log('  件数', await count())
r.end(s); await b.close()