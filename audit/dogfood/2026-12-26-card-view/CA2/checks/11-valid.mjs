// 検証: 保存が止まるか・聞かれるか・黙って消えないか
import { run, open, sleep, diff } from './lib.mjs'
await run('11-valid', async (b, r) => {
  const S = await open(b, '?screen=quotes'); const p = S.page
  const before = await S.rows(); const type = async (key, text) => { await S.tap(S.field(key)); await p.keyboard.press('Control+A'); await p.keyboard.press('Delete'); if (text) await p.keyboard.type(text); await sleep(60) }
  const err = () => p.evaluate(() => [...document.querySelectorAll('.ssg-card-form [role=alert], .ssg-card-field--invalid')].map((e) => e.innerText.replace(/\n/g, '|').slice(0, 90)))
  const val = (k) => S.field(k).evaluate((e) => e.value)
  await S.openCard(2)
  const cases = [['qty', '0'], ['qty', '1.5'], ['qty', 'abc'], ['qty', ''], ['qty', '1000'], ['price', '-1'], ['price', ''], ['item', ''], ['discount', '-5'], ['discount', '9999999']]
  for (const [k, v] of cases) {
    const orig = await val(k); await S.clearLog(); await type(k, v)
    await S.tap(S.field(k === 'note' ? 'item' : 'note')); await sleep(120); const onBlur = await err()
    await S.tap(S.main()); await sleep(450)
    const t = await S.title(); const d = diff(before, await S.rows())
    console.log(`${k}=${JSON.stringify(v)} blur:${JSON.stringify(onBlur)} 保存後 題=${t} err=${JSON.stringify(await err())} diff=${JSON.stringify(d)} 欄=${await val(k).catch(() => '?')} focus=${await p.evaluate(() => document.activeElement.getAttribute('data-ssg-card-field') ?? document.activeElement.className)}`)
    if (t !== before[1].item) { // 進んだ → 前へ + 元に戻す
      await S.tap(p.locator('.ssg-card-form-previous')); await sleep(300)
      if (d.length) { await S.page.evaluate(() => window.app.grid().undo()); await sleep(300) }
    } else await type(k, orig)
  }
  r.check('元のまま', diff(before, await S.rows()).length === 0, diff(before, await S.rows()))
  // validateRow の列の NG
  await S.field('dueDate').fill('2026-01-01'); await S.tap(S.main()); await sleep(400); console.log('row NG', await err(), await S.title()); await S.shot('v-row')
  r.check('validateRow で止まる', (await S.title()) === before[1].item && diff(before, await S.rows()).length === 0)
  await S.field('dueDate').fill(before[1].dueDate); await sleep(100); console.log('直した直後', await err())
  await type('item', '全体NG'); await S.tap(S.main()); await sleep(400); console.log('行全体', await err(), await S.title()); await S.shot('v-all')
  r.check('行全体で止まる', (await S.title()) === '全体NG' || (await S.title()) === before[1].item, await S.title())
  await type('item', before[1].item); await sleep(100)
  // 打って元へ戻した → 聞かれない
  await S.tap(p.locator('.ssg-card-form-back')); await sleep(500); r.check('元へ打ち直したら聞かれずに一覧へ', (await S.form().count()) === 0, await S.text())
  // 開いただけで全部の欄を触る(フォーカスだけ)→ 聞かれない
  for (const id of [1, 3, 4, 6]) {
    await S.openCard(id); await S.clearLog()
    for (const k of ['qty', 'price', 'discount', 'item', 'spec', 'note']) { const f = S.field(k); if ((await f.count()) && (await f.evaluate((e) => !['checkbox','date'].includes(e.type)))) await S.tap(f) }
    await S.tap(p.locator('.ssg-card-form-back')); await sleep(450); r.check(`${id}: 触っただけなら聞かれない`, (await S.form().count()) === 0, (await S.text()).slice(0, 300))
    if (await S.form().count()) { console.log(await S.text()); return }
  }
  r.check('行は不変・通知なし', diff(before, await S.rows()).length === 0 && (await S.log()).filter((x) => x.t === 'rows').length === 0)
  console.log('errors', S.errors)
})