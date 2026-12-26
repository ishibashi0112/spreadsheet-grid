// select のセルを指で直す・列のグループの開閉・ページ送り・検索欄・保存のダイアログ・自前の項目・タブの切り替え
import { launch, open, shot, cellAt, marks, bar, sheet, btn, tapBtn, done, sel, sleep, rows, diff, scroll, check } from './lib.mjs'
const b = await launch()
const tab = process.env.TAB ?? 'shift'
const { page, f } = await open(`tab=${tab}`)
const r0 = await rows(page)
await page.evaluate(() => document.querySelector('.ssg-scroll-container').scrollTo(150, 0)); await sleep(300)
let c = await cellAt(page, 2, 'd2')
await f.dtap(c); await sleep(200); await shot(page, `${tab}-select-open`)
const opt = await page.evaluate(() => { const e = [...document.querySelectorAll('[role="option"]')].find((x) => x.textContent.includes('休み')); if (!e) return null; const r = e.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2, h: r.height } })
check('ダブルタップで候補が開く', !!opt, opt)
if (opt) { await f.tap(opt); await sleep(300); check('候補を押すと入る', (await rows(page))[1].d2 === '休み', (await rows(page))[1].d2) }
check('1 セルだけ変わる', diff(r0, await rows(page)).join() === '2.d2:遅番→休み', diff(r0, await rows(page)))
await sleep(300); console.log('  選んだ後のつまみ', await marks(page), await sel(page))
// 自前の項目: 範囲を選んで「ぜんぶ休みにする」
await f.tap(await cellAt(page, 4, 'd2')); let m = await marks(page); const t = await cellAt(page, 6, 'd3'); await f.drag(m.end, t); check('範囲', (await sel(page)) === '3,4-5,5', await sel(page))
await f.press(await cellAt(page, 5, 'd3')); await tapBtn(page, f, 'ほかの操作', '.ssg-touch-bar'); await sleep(300); await shot(page, `${tab}-sheet-own`)
const r1 = await rows(page)
await tapBtn(page, f, 'ぜんぶ休みにする', '.ssg-touch-sheet'); await sleep(300)
const own = diff(r1, await rows(page)); check('自前の項目が範囲だけに効く', own.every((x) => /^[456]\.d[23]:.*→休み$/.test(x)) && (await rows(page)).slice(3, 6).every((r) => r.d2 === '休み' && r.d3 === '休み'), own)
check('自前の項目でシートが閉じる', (await sheet(page)) === null)
// 自前の項目からダイアログ
await f.press(await cellAt(page, 5, 'd2')); await tapBtn(page, f, 'ほかの操作', '.ssg-touch-bar'); await sleep(300); await tapBtn(page, f, '保存の確認を開く', '.ssg-touch-sheet'); await sleep(400)
check('ダイアログが出てシートは閉じる', !!(await page.$('.dialog')) && !(await sheet(page))); await shot(page, `${tab}-dialog`)
await tapBtn(page, f, '保存する', '.dialog'); check('保存の表示', /保存 /.test(await page.textContent('.status')))
// 2 ページ目
await f.tap(await page.evaluate(() => { const b = document.querySelector('.ssg-pager-button--next').getBoundingClientRect(); return { x: b.x + b.width / 2, y: b.y + b.height / 2 } })); await sleep(400)
c = await cellAt(page, 23, 'd2') ; check('2 ページ目', !!c)
await f.tap(c); console.log('  2 ページ目の選択', await sel(page)); m = await marks(page); const t2 = await cellAt(page, 24, 'd3'); await f.drag(m.end, t2)
await f.press(await cellAt(page, 23, 'd3')); await tapBtn(page, f, 'ほかの操作', '.ssg-touch-bar'); await sleep(300); console.log('  見出し', (await sheet(page)).text.slice(0, 40))
const r2 = await rows(page); await tapBtn(page, f, 'ぜんぶ早番にする', '.ssg-touch-sheet'); await sleep(300)
const o2 = diff(r2, await rows(page)); check('2 ページ目で自前の項目が正しい行に効く', o2.length > 0 && o2.every((x) => /^(23|24)\.d[23]:/.test(x)), o2)
// 検索欄: 選んだまま検索欄を触って打つ
await f.tap(await cellAt(page, 23, 'd2')); const q = await page.evaluate(() => { const r = document.querySelector('.search').getBoundingClientRect(); return { x: r.x + 30, y: r.y + 15 } }); await f.tap(q); await page.keyboard.type('佐藤'); await sleep(500)
check('検索欄に打てる(絞り込み)', (await page.inputValue('.search')) === '佐藤' && (await page.evaluate(() => document.querySelectorAll('.ssg-body-row[data-pane=left]').length)) === 4, [await page.inputValue('.search'), await page.evaluate(() => document.querySelectorAll('.ssg-body-row[data-pane=left]').length)])
console.log('  検索の後', await sel(page), await marks(page)); await shot(page, `${tab}-search`)
await page.fill('.search', ''); await sleep(300)
// タブの切り替え: バーを開いたまま
await f.press(await cellAt(page, 23, 'd2') ?? await cellAt(page, 3, 'd2')); check('バーが出ている', !!(await bar(page)))
await tapBtn(page, f, '売上', '.tabs'); await sleep(900); check('表が替わるとバーが消える', (await bar(page)) === null); 
await tapBtn(page, f, '勤務表', '.tabs'); await sleep(800); check('戻ってもバーは無い', (await bar(page)) === null)
check('コンソール', page.msgs.length === 0, page.msgs)
await done(b)
