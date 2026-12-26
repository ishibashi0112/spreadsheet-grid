// 画面 A: 失敗の知らせの見え方と、打った値の行き先
import { run, open, sleep, diff } from './lib.mjs'
await run('21-fail', async (b, r) => {
  const S = await open(b, ''); const p = S.page; const ev = (f, a) => p.evaluate(f, a)
  const srv = () => ev(() => window.app.server.rows.map((x) => ({ ...x })))
  const type = async (key, text) => { await S.tap(S.field(key)); await p.keyboard.press('Control+A'); await p.keyboard.press('Delete'); if (text) await p.keyboard.type(text); await sleep(60) }
  const lines = async (re) => (await S.text()).split('\n').filter((t) => re.test(t))
  const vis = () => ev(() => { const e = [...document.querySelectorAll('.ssg-card-form p,.ssg-card-form [role=alert],.ssg-card-form [role=status]')].find((x) => /保存できませんでした/.test(x.textContent)); if (!e) return 'なし'; const q = e.getBoundingClientRect(); return { y: Math.round(q.top), role: e.getAttribute('role'), live: e.closest('[aria-live]')?.getAttribute('aria-live'), hit: document.elementFromPoint(q.left + 5, q.top + 5) === e } })
  const R0 = await srv()
  await S.openCard('3'); const orig = await S.title(); await type('customer', '失敗商店'); await type('amount', '555'); await S.field('note').scrollIntoViewIfNeeded(); await type('note', '長い備考を書いた')
  await ev(() => { window.app.server.failNext = 1 }); await S.tap(S.main()); await sleep(300)
  // 次のカードで下の欄(備考)を直し始める
  await type('note', '次のカードの備考'); await sleep(1300)
  console.log('A 知らせの場所', await vis(), '次のカードの note', await S.field('note').inputValue()); await S.shot('f-scrolled')
  // 前へ戻ると
  await S.tap(S.main()); await sleep(1300) // 4 を保存して 5 へ
  console.log('5 へ', await S.title(), await lines(/保存でき/)); await S.tap(p.locator('.ssg-card-form-previous')); await sleep(300); await S.tap(p.locator('.ssg-card-form-previous')); await sleep(400)
  console.log('3 へ戻る', await S.title(), [await S.field('customer').inputValue(), await S.field('amount').inputValue(), await S.field('note').inputValue()], await lines(/保存でき/))
  r.check('A 打った 3 欄が残っている', (await S.field('customer').inputValue()) === '失敗商店', orig)
  await S.tap(p.locator('.ssg-card-form-back')); await sleep(600); console.log('一覧の知らせ', await p.locator('.ssg-root, .ssg-shell').first().innerText().then((t) => t.split('\n').filter((x) => /保存|戻し/.test(x)))); await S.shot('f-list')
  // B 保存して一覧へ → 失敗
  await S.openCard('5'); await type('customer', '一覧へ商店'); await S.tap(p.locator('.ssg-card-form-back')); await sleep(400); await ev(() => { window.app.server.failNext = 1 }); await S.tap(p.locator('.ssg-card-form button', { hasText: '保存して一覧へ' })); await sleep(400)
  console.log('B 保存中', await S.form().count(), await S.card('5').innerText()); await S.shot('f-b1'); await sleep(1100); console.log('B 後', await S.card('5').innerText()); await S.shot('f-b2'); console.log('B 知らせ', await p.locator('body').innerText().then((t) => t.split('\n').filter((x) => /保存/.test(x))))
  // C 続けて 2 枚失敗
  await S.openCard('6'); await type('customer', '六'); await ev(() => { window.app.server.failNext = 2 }); await S.tap(S.main()); await sleep(400); await type('customer', '七'); await S.tap(S.main()); await sleep(1800); console.log('C', await S.title(), await lines(/保存でき/)); await S.shot('f-c')
  await S.tap(p.locator('.ssg-card-form-back')); await sleep(500)
  // D 失敗の後、同じ行を開いて直しなおす
  await S.openCard('6'); await type('customer', '六改'); await S.tap(S.main()); await sleep(1400); console.log('D', diff(R0, await srv()), await lines(/保存でき/))
  r.check('コンソール 0', S.errors.length === 0, S.errors)
})