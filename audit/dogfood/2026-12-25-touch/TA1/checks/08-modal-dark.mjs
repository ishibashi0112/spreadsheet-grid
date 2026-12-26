// Mantine の Modal の中の表とダーク
import { launch, open, sleep, diffRows, Report } from './lib.mjs'
const R = new Report('08-modal-dark'); const b = await launch()
let s = await open(b, {})
await s.page.getByRole('button', { name: '明るさ' }).tap(); await sleep(400)
// ダーク(主の表)
let c = await s.show('E5', 'counted'); await s.longPress(c.x, c.y); await sleep(200); await s.shot('08-dark-bar')
await s.pressBar('ほかの操作'); await sleep(350); await s.shot('08-dark-sheet')
const over = await s.page.evaluate(() => { const sh = document.querySelector('.ssg-touch-sheet').getBoundingClientRect(); const e = document.elementFromPoint(195, sh.bottom - 20); return { sheet: !!e?.closest('.ssg-touch-sheet'), el: e?.className } })
R.check('シートがアプリの固定バーより上', over.sheet, JSON.stringify(over))
await s.tap(60, 18); await sleep(300); R.check('外を押すとシートが閉じる', !(await s.sheet()))
c = await s.show('E5', 'counted'); await s.longPress(c.x, c.y); await s.pressBar('ほかの操作'); await sleep(250); await s.pressSheet('メモを追加'); await sleep(400); await s.shot('08-dark-note')
await s.page.keyboard.press('Escape'); await sleep(200)
// Modal
await s.page.getByRole('button', { name: '棚の外' }).tap(); await sleep(700)
s.tab = 'extra'; const base = await s.rows()
c = await s.cell(2, 'qty'); await s.longPress(c.x, c.y); await sleep(200)
R.check('Modal: 長押しでバー', !!(await s.bar())); await s.shot('08-modal-bar')
let bar = await s.bar(); R.check('Modal: バーが画面の中', bar && bar.left >= 0 && bar.right <= 390, JSON.stringify([bar?.left, bar?.right, bar?.top]))
await s.pressBar('コピー'); R.check('Modal: コピー', (await s.clip()).trim() === '3', await s.clip())
c = await s.cell(4, 'qty'); await s.longPress(c.x, c.y); await s.pressBar('貼り付け'); await sleep(300)
let d = diffRows(base, await s.rows()); R.check('Modal: 貼り付け', d.join() === '4.qty: 5→3', d.join())
await s.longPress(c.x, c.y); await s.pressBar('ほかの操作'); await sleep(300); await s.shot('08-modal-sheet')
R.check('Modal: シートが出る', !!(await s.sheet())); const sh = await s.sheet(); console.log('   sheet', sh?.items.map((x) => x.t + (x.dis ? '(x)' : '')).join(' / '), sh?.top, sh?.bottom)
// シートの外(Modal の外の幕)を押す
await s.tap(195, 12); await sleep(400)
R.check('Modal: シートの外を押す → シートだけ閉じる', !(await s.sheet()) && (await s.page.locator('.mantine-Modal-content').count()) === 1, `modal=${await s.page.locator('.mantine-Modal-content').count()}`)
if (!(await s.page.locator('.mantine-Modal-content').count())) { await s.page.getByRole('button', { name: '棚の外' }).tap(); await sleep(700) }
// Escape(外付けのキーボード)
c = await s.cell(4, 'qty'); await s.longPress(c.x, c.y); await s.page.keyboard.press('Escape'); await sleep(300)
R.check('Modal: Escape → バーだけ閉じる', !(await s.bar()) && (await s.page.locator('.mantine-Modal-content').count()) === 1, `modal=${await s.page.locator('.mantine-Modal-content').count()}`)
if (!(await s.page.locator('.mantine-Modal-content').count())) { await s.page.getByRole('button', { name: '棚の外' }).tap(); await sleep(700) }
// 範囲のつまみとフィル
const b2 = await s.rows(); c = await s.cell(1, 'qty'); await s.tap(c.x, c.y); await sleep(450); await s.shot('08-modal-handles')
let h = (await s.handles()).filter((x) => !/mark/.test(x.cls)); const f = h.filter((x) => x.cls.includes('--fill')).at(-1); const t = await s.cell(3, 'qty')
await s.drag(f, { x: f.x, y: t.y }, { wait: 180, steps: 12 }); await sleep(300)
d = diffRows(b2, await s.rows()); R.check('Modal: フィルのつまみ', d.length >= 1 && d.every((x) => /^[23]\.qty/.test(x)), d.join(' '))
R.check('Modal は開いたまま', (await s.page.locator('.mantine-Modal-content').count()) === 1)
// Modal の中で縦に払う
const sc = await s.scroll(); c = await s.cell(3, 'item'); await s.drag(c, { x: c.x, y: c.y - 120 }, { steps: 8 }); await sleep(500); const sc2 = await s.scroll()
R.check('Modal: 払うと表がスクロール', sc2.top > sc.top, `${sc.top}→${sc2.top}`)
// ダブルタップ編集
c = await s.show(9, 'item'); await s.doubleTap(c.x, c.y); await s.page.keyboard.press('Control+A'); await s.page.keyboard.type('軍手'); await s.page.keyboard.press('Enter'); await sleep(300)
R.check('Modal: ダブルタップ編集', (await s.rows())[9].item === '軍手', (await s.rows())[9].item)
// メニューを出したまま Modal を閉じる
c = await s.show(8, 'item'); await s.longPress(c.x, c.y); await s.page.locator('.mantine-Modal-close').tap(); await sleep(500)
R.check('Modal を閉じるとバーもつまみも残らない', !(await s.bar()) && (await s.page.locator('.mantine-Modal-content').count()) === 0, `modal=${await s.page.locator('.mantine-Modal-content').count()} bar=${!!(await s.bar())}`)
s.tab = 'east'; c = await s.show('E3', 'counted'); await s.longPress(c.x, c.y); R.check('閉じた後も主の表で長押し', !!(await s.bar()))
R.check('例外・警告なし', s.errors.length === 0, s.errors.join(' | ').slice(0, 500))
R.end(); await b.close()
