// 編集中の行が外から消える → 一覧へ戻る → 行が戻る → その行のカードを押す
import { run, open, sleep } from './lib.mjs'
await run('14-reopen', async (b, r) => {
  const S = await open(b, '?screen=quotes'); const p = S.page
  const ev = (f, a) => p.evaluate(f, a)
  const hit = async (id) => { const bx = await S.card(id).boundingBox(); return { box: Math.round(bx.y), hit: await ev(([x, y]) => document.elementFromPoint(x, y)?.closest('.ssg-card')?.dataset.rowKey, [bx.x + bx.width / 2, bx.y + bx.height / 2]) } }
  await S.openCard(2); await ev(() => window.app.setRows((rs) => rs.filter((x) => x.id !== 2))); await sleep(300)
  await S.tap(p.locator('.ssg-card-form-back')); await sleep(600); console.log('閉じた', await S.form().count())
  await ev(() => window.app.setRows(window.app.makeLines(120))); await sleep(1500)
  await S.shot('reopen'); console.log('押す前', await hit(2), await hit(3))
  await S.tap(S.card(2)); await sleep(700); console.log('開いた', await S.title())
  r.check('2 を押したら 2', (await S.title()) === '外装パネル 2', await S.title())
  await S.context.close()
  // 編集画面を開かずに同じことをする
  const T = await open(b, '?screen=quotes'); await T.page.evaluate(() => window.app.setRows((rs) => rs.filter((x) => x.id !== 2))); await sleep(600); await T.page.evaluate(() => window.app.setRows(window.app.makeLines(120))); await sleep(1500)
  await T.tap(T.card(2)); await sleep(700); r.check('開かずに消して戻す → 2', (await T.title()) === '外装パネル 2', await T.title())
})