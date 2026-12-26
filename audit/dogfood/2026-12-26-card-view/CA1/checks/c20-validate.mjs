// 検証と「保存しますか」: 止まるか・直していないのに聞かないか・直したのに消えないか
import { launch, open, sleep, Report, diffRows } from './lib.mjs'
const b = await launch(); const R = new Report('c20')
const s = await open(b, {})
const before = await s.rows()
const asking = async () => (await s.page.getByRole('alertdialog').count()) > 0
await s.tap(s.card('K000002')); await sleep(400)
// 直さず、欄に触っただけ
await s.tap(s.field('counted')); await s.tap(s.field('checkedAt')); await s.field('shelf').focus(); await s.field('shelf').blur()
await s.tap(s.page.getByRole('button', { name: '一覧' })); await sleep(400)
R.check('触っただけでは聞かない', !(await asking()) && !(await s.formOpen()))
// 打って戻した
await s.tap(s.card('K000002')); await sleep(400)
await s.tap(s.field('counted')); await s.page.keyboard.type('5'); await s.page.keyboard.press('Backspace')
await s.tap(s.page.getByRole('button', { name: '一覧' })); await sleep(400)
R.check('打って消したら聞かない', !(await asking()) && !(await s.formOpen()))
// 検査
await s.tap(s.card('K000002')); await sleep(400)
for (const [v, want] of [['-1', true], ['10000', true], ['1.5', true], ['abc', true], ['1２３', false]]) {
  await s.field('counted').fill(v); await s.field('counted').blur(); await sleep(120)
  const err = await s.field('counted').getAttribute('aria-invalid')
  const msg = await s.page.evaluate(() => { const e = document.querySelector('[data-ssg-card-field="counted"]'); const id = e.getAttribute('aria-describedby'); return id ? document.getElementById(id)?.textContent : null })
  const l0 = (await s.log('rows')).length
  if (want) { await s.tap(s.btn('保存して次へ')); await sleep(250) }
  R.check(`counted=${v} は${want ? '止まる' : '通る'}`, (err === 'true') === want && (!want || (await s.log('rows')).length === l0) && (await s.title()).includes('平ワッシャー M4'), msg)
}
await s.shot('20-num-ok')
await s.field('counted').fill('')
await s.field('counted').blur()
await s.tap(s.field('checked'))
await s.tap(s.btn('保存して次へ')); await sleep(300)
R.check('validateRow で止まる(確認済みなのに数が無い)', (await s.log('rows')).length === 0 && (await s.field('counted').getAttribute('aria-invalid')) === 'true', await s.page.evaluate(() => document.activeElement?.getAttribute('data-ssg-card-field')))
await s.shot('20-validaterow')
// 必須と棚の形
await s.field('name').fill(''); await s.field('shelf').fill('a1'); await s.field('counted').fill('7')
await s.tap(s.btn('保存して次へ')); await sleep(300)
R.check('reject の列で止まる', (await s.log('rows')).length === 0, await s.page.evaluate(() => [...document.querySelectorAll('.ssg-card-field--invalid')].map((e) => e.textContent)))
await s.shot('20-reject')
// 払って戻ろうとする → 聞かれる
await s.page.evaluate(() => { document.querySelector('[data-ssg-card-body]').scrollTop = 0 })
await s.drag({ x: 40, y: 300 }, { x: 340, y: 300 }); await sleep(400)
R.check('直しかけで払うと聞く', await asking(), await s.page.getByRole('alertdialog').innerText().catch(() => ''))
await s.shot('20-ask')
await s.tap(s.page.getByRole('button', { name: '保存して一覧へ' }).last()); await sleep(400)
R.check('検査が通らないまま「保存して一覧へ」は閉じない', (await s.formOpen()) && (await s.log('rows')).length === 0)
await s.tap(s.page.getByRole('button', { name: '一覧', exact: true })); await sleep(300)
await s.tap(s.page.getByRole('button', { name: '続けて直す' })); await sleep(300)
R.check('続けて直すで欄がそのまま', (await s.field('shelf').inputValue()) === 'a1' && (await s.field('counted').inputValue()) === '7')
await s.tap(s.page.getByRole('button', { name: '一覧', exact: true })); await sleep(300)
await s.tap(s.page.getByRole('button', { name: '変更を捨てる' })); await sleep(400)
R.check('捨てると何も書かれない', !(await s.formOpen()) && diffRows(before, await s.rows()).length === 0)
// 前へで直しかけ
await s.tap(s.card('K000002')); await sleep(400); await s.field('counted').fill('9')
await s.tap(s.page.locator('.ssg-card-form-previous')); await sleep(400)
R.check('直しかけで前へ: 聞くか保存', (await asking()) || (await s.row('K000002')).counted === 9, { ask: await asking(), v: (await s.row('K000002')).counted, label: await s.page.locator('.ssg-card-form-previous').innerText(), title: await s.title() })
R.end(s.errors); await b.close()