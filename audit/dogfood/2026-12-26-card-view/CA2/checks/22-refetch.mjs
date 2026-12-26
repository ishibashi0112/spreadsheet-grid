// 画面 A: 取り直しの間・読み込み前の次の行・スクロール・絞り込み
import { run, open, sleep, diff } from './lib.mjs'
const keep = process.argv[2] ? '&keep' : ''
await run('22-refetch' + keep, async (b, r) => {
  const S = await open(b, '?screen=orders' + keep); const p = S.page; const ev = (f, a) => p.evaluate(f, a)
  const srv = () => ev(() => window.app.server.rows.map((x) => ({ ...x })))
  const type = async (key, text) => { await S.tap(S.field(key)); await p.keyboard.press('Control+A'); await p.keyboard.press('Delete'); if (text) await p.keyboard.type(text); await sleep(60) }
  const lines = async (re) => (await S.text()).split('\n').filter((t) => re.test(t))
  const M = /読み込|保存|無くな|絞り込み|捨て/
  const close = async () => { for (let i = 0; i < 4 && (await S.form().count()); i++) { const d = p.locator('.ssg-card-form button', { hasText: '捨て' }); await S.tap((await d.count()) ? d : p.locator('.ssg-card-form-back')); await sleep(500) } }
  let R0 = await srv()
  // 0 notice の残り方(もう一度)
  await S.openCard('3'); await type('customer', '失敗'); await ev(() => { window.app.server.failNext = 1 }); await S.tap(S.main()); await sleep(1400); console.log('0 次のカードで', await lines(M)); await type('customer', '4 を直す'); console.log('  直した後', await lines(M)); await S.tap(S.main()); await sleep(500); console.log('  保存した後', await S.title(), await lines(M)); await sleep(1000); await close()
  // 1 直している間に取り直し
  R0 = await srv(); await ev(() => { window.app.server.readMs = 1500 }); await S.openCard('2'); await type('customer', '取り直し中'); await ev(() => window.app.grid().refreshServerSide()); await sleep(300)
  console.log('1 取り直しの間', await S.title(), '欄', await S.field('customer').inputValue().catch(() => '無し'), await lines(M)); await S.shot('r-during'); await type('amount', '777').catch((e) => console.log('打てない')); await S.tap(S.main()); await sleep(200); console.log('  保存を押した', await S.title(), await lines(M)); await S.shot('r-wait')
  await sleep(3200); console.log('  後', await S.title(), await lines(M), diff(R0, await srv())); await close()
  r.check('1 取り直しの間の保存は後で 1 回', JSON.stringify(diff(R0, await srv()).length) === '2', diff(R0, await srv()))
  // 2 取り直しで行が動く(ほかの人が先頭に行を足した)
  R0 = await srv(); await ev(() => { window.app.server.readMs = 400 }); await S.openCard('2'); await type('customer', '動く'); await ev(() => { const s = window.app.server; s.rows = [{ ...s.rows[0], id: 9001, no: 'NEW1', customer: '新規' }, { ...s.rows[0], id: 9002, no: 'NEW2', customer: '新規2' }, ...s.rows]; window.app.grid().refreshServerSide() }); await sleep(1200)
  console.log('2 後', await S.title(), (await S.text()).split('\n').slice(0, 2), await lines(M)); await S.tap(S.main()); await sleep(1300); const a = await srv(); console.log('  diff', diff(R0, a)); r.check('2 同じ行に書く', diff(R0, a).filter((d) => !/^(len|new)/.test(d)).every((d) => d.startsWith('2.')), diff(R0, a)); await close()
  // 3 取り直しで行が消えた
  R0 = await srv(); await S.openCard('5'); await type('customer', '消えた'); await ev(() => { const s = window.app.server; s.rows = s.rows.filter((x) => x.id !== 5); window.app.grid().refreshServerSide() }); await sleep(1300); console.log('3', await S.title(), await lines(M)); await S.shot('r-gone'); await S.tap(S.main()); await sleep(1300); r.check('3 ほかの行に書かない', diff(R0, await srv()).every((d) => /^len/.test(d)), diff(R0, await srv())); await close()
  r.check('コンソール 0', S.errors.length === 0, S.errors)
})