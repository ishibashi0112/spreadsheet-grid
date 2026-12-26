// 表で付けた列フィルターを、カードに替えてから直せるか・チップから開けるか・絞り込みから外れる保存。node 13-filter-edit.mjs [query]
import { launch, open, sleep, R, diff } from './lib.mjs'
const q = process.argv[2] ?? ''; const b = await launch(); const r = new R('13 ' + q)
const s = await open(b, { query: 'view=table&' + q }); const base = await s.rows()
const count = () => s.page.evaluate(() => document.querySelector('.ssg-root').innerText.match(/行 [\d, /]+/)?.[0])
const mgr = async () => { await s.tapEl(s.page.locator('.ssg-root button', { hasText: '絞り込み' })); await sleep(500) }
const esc = async () => { for (let i = 0; i < 4 && await s.page.locator('.ssg-popover, .ssg-filter-popover').filter({ visible: true }).count(); i++) { await s.page.keyboard.press('Escape'); await sleep(300) } }
await mgr(); await s.page.locator('.ssg-toolpanel select').first().selectOption({ label: '測定値' }); await sleep(600)
await s.page.locator('.ssg-filter-popover input').first().fill('50'); await s.tapEl(s.page.locator('.ssg-filter-popover button', { hasText: '適用' })); await sleep(500)
await esc(); console.log('  表で 測定値 >= 50', await count(), JSON.stringify((await s.ev((a) => a.grid().getState().filters)).columnFilters))
await s.ev((a) => a.setForced('cards')); await sleep(600); r.check('カードでも同じ絞り込み', /行 (?!300)/.test(await count()), await count())
await mgr(); await s.shot('13-mgr' + q.replace(/\W/g, '')); console.log('  ボタン', await s.page.locator('.ssg-toolpanel button').evaluateAll((x) => x.map((e) => e.getAttribute('aria-label') || e.textContent)))
const edit = s.page.locator('.ssg-toolpanel button').filter({ hasText: /測定値/ }).or(s.page.locator('.ssg-toolpanel button[aria-label*="測定値"]')).first()
await s.tapEl(edit); await sleep(1000); r.check('カードで適用中の条件を直す画面が開く', await s.page.locator('.ssg-filter-popover').count() > 0)
await s.page.locator('.ssg-toolpanel select').first().selectOption({ label: '状態' }).catch(() => {}); await sleep(1000); r.check('カードで条件を足す画面が開く', await s.page.locator('.ssg-filter-popover').count() > 0)
await esc()
const t = await s.page.locator('.ssg-card').evaluateAll((x) => x.slice(0, 4).map((e) => e.querySelector('button').getAttribute('aria-label')))
await s.tapEl(s.page.locator('.ssg-card').first()); await sleep(600); const f = await s.form(); const id = base.find((x) => x.name === f.title).id; const pos = (x) => x?.text.match(/(\d+) \/ (\d+)/)?.[0]
await s.field('measure').fill('10'); await s.main(); await sleep(500); const f2 = await s.form(); console.log('  外れる保存', f.title, pos(f), '→', f2?.title, pos(f2), t); r.check('次のカードへ(飛ばさない)', t[1].startsWith(f2?.title))
const d = diff(base, await s.rows()); r.check('その行だけ', d.length === 1 && d[0].startsWith(id + '.measure'), d)
// 連続で 5 件
const seen = [f2?.title]; for (let i = 0; i < 4; i++) { const c = await s.form(); await s.field('measure').fill('1' + i); await s.main(); await sleep(400); seen.push((await s.form())?.title); if (seen.at(-1) === seen.at(-2)) console.log('  止まった', (await s.form()).text.replace(/\n/g, '|').slice(0, 260)) }
console.log('  続けて', seen, pos(await s.form())); r.check('5 件とも入る', diff(base, await s.rows()).length === 5, diff(base, await s.rows()))
r.check('飛ばした行が無い', JSON.stringify(base.filter((x) => x.measure >= 50).slice(1, 6).map((x) => x.name)) === JSON.stringify(seen), base.filter((x) => x.measure >= 50).slice(1, 6).map((x) => x.name))
r.end(s); await b.close()