// 編集中の長押し・フィル・検索バー・メモ・詳細のダイアログ・絞り込み・並べ替え
import { launch, open, sleep, diffRows, Report } from './lib.mjs'
const tab = process.argv[2] ?? 'east'; const P = tab === 'east' ? 'E' : 'W'
const R = new Report('07-edit-fill ' + tab); const b = await launch()
let s = await open(b, { tab }); const base = await s.rows()
// 編集中に別のセルを長押し
let c = await s.show(P + 3, 'counted'); await s.doubleTap(c.x, c.y); await s.page.keyboard.type('55')
c = await s.cell(P + 6, 'counted'); await s.longPress(c.x, c.y); await sleep(200)
let d = diffRows(base, await s.rows())
R.check('編集中に別のセルを長押し: 確定してバーが出る', d.join() === `${P}3.counted: null→55` && !!(await s.bar()) && (await s.selection()).includes('"row":5'), d.join() + ' ' + (await s.selection()))
await s.shot(`07-${tab}-edit-longpress`)
await s.pressBar('コピー')
// 編集中の入力欄そのものを長押し
c = await s.cell(P + 3, 'counted'); await s.doubleTap(c.x, c.y); await s.longPress(c.x, c.y)
R.check('入力欄の長押しではバーを出さない・編集のまま', !(await s.bar()) && (await s.page.evaluate(() => document.activeElement.tagName)) === 'INPUT')
c = await s.cell(P + 7, 'counted'); await s.tap(c.x, c.y); await sleep(200)
d = diffRows(base, await s.rows()); R.check('変えずに確定', d.join() === `${P}3.counted: null→55`, d.join())
// フィル: 1, 2 → 続き
await s.page.evaluate((t) => { const g = window.app[t].grid(); const k = t === 'east' ? 'E' : 'W'; g.setCellValues([{ rowKey: k + 3, columnKey: 'counted', value: 1 }, { rowKey: k + 4, columnKey: 'counted', value: 2 }]) }, tab)
await sleep(200); const base2 = await s.rows()
c = await s.cell(P + 3, 'counted'); await s.tap(c.x, c.y); await sleep(450)
await s.page.evaluate((t) => window.app[t].grid().selectRange({ start: { row: 2, col: 4 }, end: { row: 3, col: 4 } }), tab); await sleep(300)
const pick = async (n) => (await s.handles()).find((x) => x.cls.includes('handle--' + n) && !/mark/.test(x.cls))
let f = await pick('fill'); let t = await s.cell(P + 8, 'counted')
await s.drag({ x: f.x, y: f.y }, { x: f.x, y: t.y }, { wait: 180, steps: 14, release: false }); await s.shot(`07-${tab}-filling`); await s.send('touchEnd', []); await sleep(350)
d = diffRows(base2, await s.rows())
R.check('フィルのつまみで続きを埋める', d.join(' ') === [5, 6, 7, 8].map((n) => `${P}${n}.counted: null→${n - 2}`).join(' '), d.join(' '))
await s.shot(`07-${tab}-filled`)
const opt = await s.rect('.ssg-fill-options'); R.check('埋めたあとのボタンが出る', !!opt, JSON.stringify(opt))
if (opt) { await s.tap(opt.x, opt.y); await sleep(250); await s.shot(`07-${tab}-fillmenu`); const it = await s.page.evaluate(() => [...document.querySelectorAll('.ssg-fill-menu button,.ssg-fill-menu [role^=menuitem]')].map((e) => { const r = e.getBoundingClientRect(); return { t: e.textContent, x: r.x + r.width / 2, y: r.y + r.height / 2, h: r.height, w: r.width } })); console.log('   フィルのメニュー', JSON.stringify(it)); const copy = it.find((x) => /コピー/.test(x.t)); if (copy) { await s.tap(copy.x, copy.y); await sleep(250); d = diffRows(base2, await s.rows()); R.check('コピーに選び直す', d.length === 4 && d.every((x) => /→[12]$/.test(x)), d.join(' ')) } }
await s.page.getByRole('button', { name: '元に戻す' }).last().tap(); await sleep(250)
d = diffRows(base2, await s.rows()); R.check('元に戻す 1 回でフィルが戻る', d.length === 0, d.join(' '))
// 検索バーと一緒に
await s.page.getByRole('button', { name: 'さがす' }).last().tap(); await sleep(400)
await s.page.keyboard.type('ボルト'); await sleep(500); await s.shot(`07-${tab}-find`)
c = await s.show(P + 6, 'counted'); await s.longPress(c.x, c.y); R.check('検索バーを開いたまま長押し', !!(await s.bar())); await s.shot(`07-${tab}-find-bar`)
await s.tap(60, 18); await sleep(300)
R.check('表の外を押すとバーが閉じる', !(await s.bar()))
const close = await s.page.evaluate(() => { const e = [...document.querySelectorAll('.ssg-find-bar button')].at(-1); const r = e.getBoundingClientRect(); return { t: e.getAttribute('aria-label'), x: r.x + r.width / 2, y: r.y + r.height / 2 } }); await s.tap(close.x, close.y); await sleep(200)
// メモ
c = await s.show(P + 4, 'counted'); await s.longPress(c.x, c.y); await s.pressBar('ほかの操作'); await sleep(250); await s.pressSheet('メモを追加'); await sleep(500)
R.check('メモの画面にフォーカス', (await s.page.evaluate(() => document.activeElement.tagName)) === 'TEXTAREA'); await s.page.keyboard.type('数え直し'); await s.shot(`07-${tab}-note`)
await s.page.getByRole('button', { name: '保存', exact: true }).first().tap().catch(() => {}); await sleep(300)
const notes = await s.page.evaluate((t) => window.app[t].notes(), tab); R.check('メモが保存される', notes.length === 1 && notes[0].rowKey === P + 4 && notes[0].text === '数え直し', JSON.stringify(notes))
if (await s.page.evaluate(() => !!document.querySelector('.ssg-note-editor'))) { await s.tap(60, 18); await sleep(300); console.log('   メモ(外を押した後)', JSON.stringify(await s.page.evaluate((t) => window.app[t].notes(), tab))) }
// 詳細(アプリの Modal)を右クリックの項目から
c = await s.show(P + 4, 'counted'); await s.longPress(c.x, c.y); await s.pressBar('ほかの操作'); await sleep(250); await s.pressSheet('品物の詳細を開く'); await sleep(500)
await s.shot(`07-${tab}-detail`); R.check('アプリのダイアログが開きシートは閉じる', (await s.page.locator('.mantine-Modal-content').count()) === 1 && !(await s.sheet()))
await s.page.locator('.mantine-Modal-close').tap(); await sleep(400)
R.check('例外・警告なし', s.errors.length === 0, s.errors.join(' | ').slice(0, 500))
R.end(); await b.close()
