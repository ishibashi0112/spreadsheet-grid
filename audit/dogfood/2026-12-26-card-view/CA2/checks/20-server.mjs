// 画面 A: 保存 1 秒・失敗・連打・取り直し・先の行
import { run, open, sleep, diff } from './lib.mjs'
await run('20-server', async (b, r) => {
  const S = await open(b, ''); const p = S.page; const ev = (f, a) => p.evaluate(f, a)
  const srv = () => ev(() => window.app.server.rows.map((x) => ({ ...x })))
  const type = async (key, text) => { await S.tap(S.field(key)); await p.keyboard.press('Control+A'); await p.keyboard.press('Delete'); if (text) await p.keyboard.type(text); await sleep(60) }
  const lines = async (re) => (await S.text()).split('\n').filter((t) => re.test(t))
  const W = () => ev(() => window.app.server.writes.length)
  let R0 = await srv()
  const ids = await p.locator('.ssg-card').evaluateAll((e) => e.map((x) => x.dataset.rowKey)); console.log('最初の行', ids.slice(0, 5))
  await S.openCard(ids[0]); const t0 = await S.title()
  // 1 保存(1 秒)の間
  await type('customer', '甲商店'); await type('amount', '4321'); let w0 = await W(); await S.tap(S.main()); await sleep(300)
  console.log('保存中', await S.title(), await S.main().innerText(), await S.main().isDisabled(), await S.main().getAttribute('aria-disabled')); await S.shot('s-saving')
  await S.tap(S.main()); await S.tap(S.main()); await S.tap(S.field('note')).catch((e) => console.log('note 押せない')); await p.keyboard.type('保存中に打つ'); await sleep(1300)
  console.log('保存後', await S.title(), 'note=', await S.field('note').inputValue().catch(() => '-')); let R1 = await srv(); console.log('diff', diff(R0, R1), 'writes', (await W()) - w0); await S.shot('s-saved')
  r.check('1 連打でも updateRows 1 回・1 行', (await W()) - w0 === 1 && diff(R0, R1).length === 2)
  // 2 失敗
  R0 = await srv(); w0 = await W(); await S.tap(p.locator('.ssg-card-form-back')); await sleep(500); if (await S.form().count()) { console.log('聞かれた', await lines(/変更/)); await S.tap(p.locator('.ssg-card-form button', { hasText: '捨て' })); await sleep(500) }
  await S.openCard(ids[2]); await type('customer', '失敗商店'); await ev(() => { window.app.server.failNext = 1 }); await S.tap(S.main()); await sleep(1500)
  console.log('失敗', await S.title(), await lines(/保存でき|サーバー/), '欄', await S.field('customer').inputValue(), 'main', await S.main().innerText()); await S.shot('s-fail')
  r.check('2 失敗で留まり直しは残る', (await S.field('customer').inputValue()) === '失敗商店' && diff(R0, await srv()).length === 0)
  await S.tap(S.main()); await sleep(1400); r.check('2 もう一度で保存', diff(R0, await srv()).length === 1, diff(R0, await srv())); console.log('題', await S.title(), 'log', (await S.log()).filter((x) => x.t === 'writeError').length)
  // 3 失敗 → 一覧へ戻る → 捨てる: カードはサーバーの値
  await S.tap(p.locator('.ssg-card-form-back')); await sleep(500); await S.openCard(ids[4]); const orig = await S.title(); await type('customer', '捨てる商店'); await ev(() => { window.app.server.failNext = 1 }); await S.tap(S.main()); await sleep(1500); await S.tap(p.locator('.ssg-card-form-back')); await sleep(400); await S.tap(p.locator('.ssg-card-form button', { hasText: '捨て' })); await sleep(600)
  r.check('3 捨てたら元の値', (await S.card(ids[4]).innerText()).includes(orig), await S.card(ids[4]).innerText()); await S.shot('s-list-afterfail')
  // 4 「保存して一覧へ」中に失敗
  await S.openCard(ids[4]); await type('customer', '一覧へ商店'); await S.tap(p.locator('.ssg-card-form-back')); await sleep(300); await ev(() => { window.app.server.failNext = 1 }); await S.tap(p.locator('.ssg-card-form button', { hasText: '保存して一覧へ' })); await sleep(200); await S.shot('s-ask-saving'); await sleep(1300)
  console.log('4', await S.form().count(), await lines(/保存でき|サーバー|変更/)); await S.shot('s-ask-fail')
  r.check('コンソール 0', S.errors.length === 0, S.errors)
})