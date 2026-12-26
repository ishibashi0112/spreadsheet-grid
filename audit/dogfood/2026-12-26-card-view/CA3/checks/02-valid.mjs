// 検証・直しかけの扱い・戻り方
import { launch, open, sleep, diff, R } from './lib.mjs'
const q = process.argv[2] ?? ''
const b = await launch(); const s = await open(b, { query: q }); const r = new R('02-valid ' + q)
const before = await s.rows()
const typeInto = async (k, v) => { await s.tapEl(s.field(k)); await s.page.keyboard.press('Control+A'); if (v === '') await s.page.keyboard.press('Delete'); else await s.page.keyboard.type(v) }
const errs = () => s.page.evaluate(() => [...document.querySelectorAll('.ssg-card-form [class*=error], .ssg-card-form [role=alert]')].map((e) => e.textContent))
await s.tapEl(s.card('送風機 01')); await sleep(400)
// 触って元の値に戻す → 直しかけにならない
await typeInto('measure', '55'); r.check('直しかけ', (await s.form()).main === '保存して次へ'); 
const pv = s.page.locator('.ssg-card-form-previous'); console.log('   前へボタン', await pv.textContent(), await pv.getAttribute('aria-label'))
await typeInto('measure', '23.7'); r.check('元の値へ戻すと直しかけでない', (await s.form()).main === '次へ', (await s.form()).main)
await typeInto('measure', '23.70'); r.check('23.70 でも直しかけでない', (await s.form()).main === '次へ', (await s.form()).main)
await typeInto('measure', '150'); await s.tapEl('.ssg-card-form-title'); await sleep(200)
console.log('   範囲外', await errs()); await s.main(); r.check('max 超えは保存しない', (await s.form()).title === '送風機 01号' && (await s.log()).rowsChange === 0)
await s.shot('02-max')
await typeInto('measure', 'あいう'); await s.main(); console.log('   文字', await errs()); r.check('文字は保存しない', (await s.log()).rowsChange === 0, diff(before, await s.rows()))
await typeInto('measure', '４５．６'); await s.main(); r.check('全角の数', diff(before, await s.rows()).join() === '2.measure: 23.7→45.6', diff(before, await s.rows()))
r.check('次の行へ', (await s.form()).title === '受変電盤 01号')
// 前へ + 直しかけ
await typeInto('name', '  '); await s.prev(); r.check('前へで聞く', await s.page.getByRole('button', { name: '保存して前へ' }).isVisible()); await s.tapEl(s.page.getByRole('button', { name: '保存して前へ' })); await sleep(300); r.check('設備名が空なら前へでも止まる', (await s.form()).title.trim() === '' || (await s.form()).text.includes('設備名を入れてください'), await errs())
await typeInto('name', '受変電盤 X'); await s.prev(); await s.tapEl(s.page.getByRole('button', { name: '保存して前へ' })); await sleep(400); r.check('前へで保存', (await s.rows())[2].name === '受変電盤 X' && (await s.form()).title === '送風機 01号', (await s.form()).title)
// 一覧ボタン + 直しかけ → 確かめ
await typeInto('measure', '1'); await s.tapEl('.ssg-card-form-back'); await sleep(400); await s.shot('02-confirm')
console.log('   確かめ', await s.page.evaluate(() => [...document.querySelectorAll('[role=alertdialog],[role=dialog]')].map((e) => [e.getAttribute('role'), e.getAttribute('aria-label') ?? e.getAttribute('aria-labelledby'), e.innerText.slice(0, 200)])))
await s.tapEl(s.page.getByRole('button', { name: '続けて直す' })); r.check('続けて直すで残る', (await s.form())?.main === '保存して次へ' && (await s.field('measure').inputValue()) === '1', await s.field('measure').inputValue())
await s.tapEl('.ssg-card-form-back'); await sleep(300); await s.tapEl(s.page.getByRole('button', { name: '変更を捨てる' })); await sleep(400)
r.check('捨てて一覧へ', (await s.form()) === null && (await s.rows())[1].measure === 45.6)
// 直していないのに聞かれないか: 全種類の欄を触るだけ
await s.tapEl(s.card('冷却塔 01')); await sleep(400)
for (const k of ['measure', 'checkedAt', 'note', 'nextDate', 'nextTime', 'name']) { await s.tapEl(s.field(k)); }
await s.tapEl(s.field('staff')); await sleep(300); await s.tapEl(s.page.locator('.ssg-card-form button', { hasText: '完了' }).first()); await sleep(300)
await s.tapEl(s.field('place')); await sleep(300); await s.tapEl(s.page.locator('.ssg-card-form button', { hasText: '戻る' }).first()); await sleep(300)
await s.tapEl(s.field('abnormal')); await s.tapEl(s.field('abnormal'))
r.check('触っただけは直しかけでない', (await s.form()).main === '次へ', (await s.form()).main)
const n0 = (await s.log()).rowsChange; await s.main(); r.check('次へで書かない(要修理・所見なしでも進める)', (await s.log()).rowsChange === n0 && (await s.form()).title === 'ボイラー 01号', (await s.form()).title)
// Esc / CloseWatcher(Android の戻るの代わり)
await s.page.keyboard.press('Escape'); await sleep(600); r.check('Esc で一覧へ', (await s.form()) === null)
await s.tapEl(s.card('冷却塔 01')); await sleep(500); await typeInto('measure', '9'); await s.page.keyboard.press('Escape'); await sleep(500)
r.check('直しかけで Esc は聞く', await s.page.getByRole('button', { name: '変更を捨てる' }).isVisible()); await s.page.keyboard.press('Escape'); await sleep(500)
console.log('   もう一度 Esc', (await s.form())?.main, await s.page.getByRole('button', { name: '変更を捨てる' }).isVisible().catch(() => false), await s.field('measure').inputValue())
r.end(s); await b.close()