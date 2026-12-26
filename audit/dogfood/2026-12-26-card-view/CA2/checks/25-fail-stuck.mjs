// 取り直しが失敗したまま「保存して一覧へ」/ 画面から絞り込みと並べ替え
import { run, open, sleep, diff } from './lib.mjs'
await run('25-fail-stuck', async (b, r) => {
  const S = await open(b, '?screen=orders'); const p = S.page; const ev = (f, a) => p.evaluate(f, a)
  const type = async (key, text) => { await S.tap(S.field(key)); await p.keyboard.press('Control+A'); await p.keyboard.press('Delete'); if (text) await p.keyboard.type(text); await sleep(60) }
  await S.openCard('2'); await type('customer', '取り直し失敗中'); await ev(() => { window.app.server.failRead = 1; window.app.grid().refreshServerSide() }); await sleep(900)
  await S.tap(p.locator('.ssg-card-form-back')); await sleep(400); await S.tap(p.locator('.ssg-card-form button', { hasText: '保存して一覧へ' })); await sleep(2500)
  console.log('form', await S.form().count(), (await S.text()).split('\n').filter((t) => /読み込|保存/.test(t)), 'gets', await ev(() => window.app.server.gets.length), 'フォームの中のボタン', (await p.locator('.ssg-card-form button').allInnerTexts())); await S.shot('stuck')
  await S.tap(p.locator('.ssg-card-form-back')); await sleep(400); await S.tap(p.locator('.ssg-card-form button', { hasText: '捨て' })); await sleep(700); await S.shot('stuck-list'); console.log('一覧', (await p.locator('body').innerText()).split('\n').filter((t) => /再|失敗/.test(t)))
  await S.context.close()
  // 絞り込み
  const T = await open(b, '?screen=orders'); const q = T.page
  await T.tap(q.locator('button', { hasText: '絞り込み' })); await sleep(700); await T.shot('p-filter'); console.log('panel', (await q.locator('.ssg-toolpanel').innerText()).replace(/\n/g, ' ').slice(0, 300))
  await T.tap(q.locator('.ssg-toolpanel button', { hasText: '状態' }).first()).catch((e) => console.log('状態のボタンが無い')); await sleep(700); await T.shot('p-filter2'); console.log('popover', (await q.locator('.ssg-filter-popover').innerText().catch(() => 'なし')).replace(/\n/g, ' ').slice(0, 200))
  r.check('コンソール 0', T.errors.length === 0, T.errors)
})