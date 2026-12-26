// 触っただけ・印だけの検証・聞き返しの 3 つの道・黙って消えないか
import { run, open, sleep, diff } from './lib.mjs'
await run('12-ask', async (b, r) => {
  const S = await open(b, '?screen=quotes'); const p = S.page
  const before = await S.rows()
  const type = async (key, text) => { await S.tap(S.field(key)); await p.keyboard.press('Control+A'); await p.keyboard.press('Delete'); if (text) await p.keyboard.type(text); await sleep(60) }
  for (const id of [4, 6]) {
    await S.openCard(id)
    for (const k of ['qty', 'price', 'discount', 'item', 'spec', 'note']) { const f = S.field(k); if ((await f.count()) && !['checkbox', 'date'].includes(await f.evaluate((e) => e.type))) await S.tap(f) }
    await S.tap(p.locator('.ssg-card-form-back')); await sleep(450); r.check(`${id}: 触っただけなら聞かれない`, (await S.form().count()) === 0)
  }
  // rating を開いて触らず閉じる
  await S.openCard(3); await S.tap(S.field('rating')); await sleep(300); await S.tap(S.field('item')); await sleep(200); await S.tap(p.locator('.ssg-card-form-back')); await sleep(450)
  r.check('custom を開いて閉じただけなら聞かれない', (await S.form().count()) === 0, (await S.text()).slice(-200))
  if (await S.form().count()) { await S.shot('a-custom'); await p.locator('.ssg-card-form button', { hasText: /捨て/ }).click(); await sleep(400) }
  // mark
  await S.openCard(2); await type('discount', '-5'); await S.tap(S.field('item')); await sleep(150)
  console.log('mark の文', await p.locator('.ssg-card-field-message').allInnerTexts()); await S.shot('a-mark'); await type('discount', '0')
  // 聞き返し
  await type('item', '新しい名前'); await S.tap(p.locator('.ssg-card-form-back')); await sleep(400)
  console.log('確かめ', await p.locator('.ssg-card-form button').allInnerTexts()); await S.shot('a-ask')
  const btn = (t) => p.locator('.ssg-card-form button', { hasText: t }).last()
  await S.tap(btn('続けて直す')); await sleep(300); r.check('続けて直す', (await S.field('item').inputValue()) === '新しい名前')
  // 払う → 聞く → 捨てる
  await S.drag({ x: 20, y: 300 }, { x: 330, y: 310 }); await sleep(400); r.check('払っても聞かれる', (await btn('続けて直す').count()) === 1); await S.shot('a-ask-swipe')
  await S.tap(btn('捨て')); await sleep(500); r.check('捨てて一覧へ', (await S.form().count()) === 0 && diff(before, await S.rows()).length === 0)
  await S.openCard(2); await type('item', '新しい名前'); await S.tap(p.locator('.ssg-card-form-back')); await sleep(400); await S.tap(btn('保存して')); await sleep(600)
  r.check('保存して一覧へ', (await S.form().count()) === 0 && diff(before, await S.rows()).length === 1, diff(before, await S.rows()))
  // 前へ で直しかけ
  await S.openCard(3); await type('item', '前へで'); await S.tap(p.locator('.ssg-card-form-previous')); await sleep(500)
  console.log('前へ', await S.title(), diff(before, await S.rows()), (await p.locator('.ssg-card-form button').allInnerTexts()).slice(-4)); await S.shot('a-prev')
  await S.end; r.check('コンソール 0', S.errors.length === 0, S.errors)
})