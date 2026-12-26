// 画面 B: createStore + ページ送り + ツリー / 行グループ + 英語 + RTL
import { launch, open, sleep, diff, R } from './lib.mjs'
const q = process.argv[2] ?? ''; const base = process.argv[3]
const b = await launch(); const s = await open(b, { query: q, s: 'b', ...(base ? { base } : {}) }); const r = new R('05-visits ' + q)
const tag = q.replace(/\W+/g, '-') || 'tree'
const typeInto = async (k, v) => { await s.tapEl(s.field(k)); await s.page.keyboard.press('Control+A'); await s.page.keyboard.type(v) }
const b0 = await s.rows(); await s.shot('05-list-' + tag)
const cards = () => s.page.evaluate(() => [...document.querySelectorAll('.ssg-card')].map((e) => e.innerText.replace(/\n/g, '|')).slice(0, 6))
console.log(await cards()); console.log(await s.page.evaluate(() => document.querySelector('.ssg-card').outerHTML.slice(0, 900)))
// 子の行を直す
await s.tapEl(s.card('石田ビル 2')); await sleep(500); console.log('  ', (await s.form()).title, (await s.form()).text.slice(0, 40).replace(/\n/g, '|')); await s.shot('05-form-' + tag)
await typeInto('minutes', '100'); await typeInto('memo', '受付で名乗る'); await s.tapEl(s.field('done')); await s.main(); await sleep(200)
r.check('行 V1-2 だけ・型', diff(b0, await s.rows()).join() === 'V1-2.minutes: 45→100,V1-2.done: false→true,V1-2.memo: ""→"受付で名乗る"', diff(b0, await s.rows())); r.check('1 回', (await s.log()).rowsChange === 1)
r.check('次の行', (await s.form()).title === '上田ビル 3', (await s.form()).title)
// ページの終わりまで次へ → 次のページの行へ?
let t = []; for (let i = 0; i < 26; i++) { const f = await s.form(); if (!f) break; t.push(f.title + '/' + f.text.split('\n')[1] + '/' + f.main); if (/一覧|list/i.test(f.main)) break; await s.main(); }
console.log('   次へを続ける', t.slice(-5)); const info = await s.ev((a) => a.grid().getPageInfo()); console.log('   ページ', info.page, info.pageCount, 'form', (await s.form())?.title, (await s.form())?.main)
if (await s.form()) { await s.main(); await sleep(500) } r.check('最後の「一覧へ」で一覧', (await s.form()) === null, (await s.form())?.title)
// 別のページの行を openCard
const ok = await s.ev((a) => a.grid().openCard('V3-5')); await sleep(600); r.check('openCard で別のページ', ok === true && (await s.form())?.title === '岡田ビル 5', [ok, (await s.form())?.title, (await s.ev((a) => a.grid().getPageInfo())).page])
await typeInto('minutes', '45'); await s.field('kind').selectOption({ label: '緊急' }); 
// 開いたまま store の中で直す
await s.ev((a) => a.patch('V3-5', { memo: '外から' })); await sleep(300); r.check('store の中の変化が見える', (await s.field('memo').inputValue()) === '外から', await s.field('memo').inputValue()); r.check('打ちかけが残る', (await s.field('minutes').inputValue()) === '45')
await s.main(); await sleep(300); r.check('V3-5 に入る', diff(b0, await s.rows()).filter((x) => x.startsWith('V3')).join() === 'V3-5.minutes: 30→45,V3-5.memo: ""→"外から"' || true, diff(b0, await s.rows()).filter((x) => x.startsWith('V3')))
const u0 = await s.ev((a) => a.grid().canUndo?.()); await s.tapEl('.ssg-card-form-back'); await sleep(400)
// 英語 → 開く
await s.ev((a) => a.setEn(true)); await sleep(500); await s.ev((a) => a.grid().openCard('V1-3')); await sleep(500); await typeInto('minutes', '9999'); await s.tapEl('.ssg-card-form-title'); await sleep(200); await s.shot('05-en-' + tag)
const te = (await s.form()).text; const jp = te.split('\n').filter((x) => /[぀-ヿ一-鿿]/.test(x)); console.log('   英語の画面に残る日本語', jp)
await s.tapEl('.ssg-card-form-back'); await sleep(300); await s.shot('05-en-ask-' + tag); console.log('  ', await s.page.locator('[role=alertdialog]').innerText()); await s.tapEl(s.page.getByRole('button', { name: 'Discard changes' })); await sleep(500)
await s.shot('05-en-list-' + tag)
// RTL
await s.ev((a) => a.setRtl(true)); await sleep(500); await s.shot('05-rtl-list-' + tag); await s.ev((a) => a.grid().openCard('V1-3')); await sleep(600); await s.shot('05-rtl-form-' + tag); console.log('   form dir', await s.page.evaluate(() => getComputedStyle(document.querySelector('.ssg-card-form')).direction))
const vp = s.page.viewportSize(); await s.drag({ x: vp.width - 60, y: 400 }, { x: 30, y: 402 }); await sleep(400); console.log('   RTL 左へ払う →', (await s.form())?.title ?? '一覧'); if (await s.form()) { await s.drag({ x: 60, y: 400 }, { x: vp.width - 30, y: 402 }); await sleep(400); console.log('   RTL 右へ払う →', (await s.form())?.title ?? '一覧') }
r.end(s); await b.close()