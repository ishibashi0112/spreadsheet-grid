// 直しかけの行が消える → 「次へ」→ 戻る → 行が戻る → 押す
import { run, open, sleep } from './lib.mjs'
await run('15-gone-next', async (b, r) => {
  const S = await open(b, '?screen=quotes'); const p = S.page
  const ev = (f, a) => p.evaluate(f, a)
  const hit = async (id) => { const bx = await S.card(id).boundingBox(); return { box: Math.round(bx.y), hit: await ev(([x, y]) => { const e = document.elementFromPoint(x, y); return e?.closest('.ssg-card')?.dataset.rowKey ?? e?.className }, [bx.x + bx.width / 2, bx.y + bx.height / 2]) } }
  const type = async (key, text) => { await S.tap(S.field(key)); await p.keyboard.press('Control+A'); await p.keyboard.press('Delete'); if (text) await p.keyboard.type(text); await sleep(60) }
  await S.openCard(2); if (!process.argv[2]) await type('item', '消える行'); await ev(() => window.app.setRows((rs) => rs.filter((x) => x.id !== 2))); await sleep(300)
  console.log('main', await S.main().innerText()); await S.tap(S.main()); await sleep(500); console.log('次へを押した後', await S.title(), (await p.locator('.ssg-card-form button').allInnerTexts()).slice(-4)); await S.shot('gone-next')
  const d = p.locator('.ssg-card-form button', { hasText: '捨て' }); if (await d.count()) { await S.tap(d); await sleep(600); console.log('捨てた後', await S.form().count(), await S.title()) }
  await S.shot('gone-next2')
  if (await S.form().count()) { await S.tap(p.locator('.ssg-card-form-back')); await sleep(600) } console.log('閉じた', await S.form().count())
  await ev(() => window.app.setRows(window.app.makeLines(120))); await sleep(1500)
  console.log('押す前', await hit(2), await hit(3)); await S.shot('gone-reopen')
  await S.tap(S.card(2)); await sleep(700); r.check('2 を押したら 2', (await S.title()) === '外装パネル 2', await S.title())
})