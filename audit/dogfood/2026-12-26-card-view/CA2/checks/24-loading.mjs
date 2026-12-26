// 読み込めていない先の行・取り直しの失敗・絞り込み・スクロール
import { run, open, sleep, diff } from './lib.mjs'
await run('24-loading', async (b, r) => {
  const S = await open(b, '?screen=orders'); const p = S.page; const ev = (f, a) => p.evaluate(f, a)
  const srv = () => ev(() => window.app.server.rows.map((x) => ({ ...x })))
  const type = async (key, text) => { await S.tap(S.field(key)); await p.keyboard.press('Control+A'); await p.keyboard.press('Delete'); if (text) await p.keyboard.type(text); await sleep(60) }
  const st = async (n) => console.log(n, '| 題', await S.title(), '|', (await S.text()).split('\n')[1], '| 案内', (await S.text()).split('\n').filter((t) => /読み込|できません|やり直|再/.test(t)), '| main', await S.main().innerText(), await S.main().isDisabled(), 'prev', await p.locator('.ssg-card-form-previous').isDisabled())
  // 1 端から先へ: 49 件目を開いて次へを続ける
  await ev(() => { window.app.server.readMs = 1200 })
  await ev(() => window.app.grid().openCard(48)); await sleep(600); await st('48 を openCard')
  for (let i = 0; i < 5; i++) { await S.tap(S.main()).catch(() => console.log('押せない')); await sleep(350); await st('次へ' + i) }
  await S.shot('l-next'); await sleep(1500); await st('待った後'); await S.tap(p.locator('.ssg-card-form-back')); await sleep(600); await S.shot('l-back'); console.log('一覧の行', await p.locator('.ssg-card').evaluateAll((e) => e.map((x) => x.dataset.rowKey).slice(0, 8)))
  // 2 取り直しが失敗
  await ev(() => { window.app.server.readMs = 300; window.app.grid().scrollToRow?.(0) }); await sleep(800); const R0 = await srv()
  const id = await p.locator('.ssg-card').nth(1).getAttribute('data-row-key'); await S.openCard(id); await type('customer', '取り直し失敗中'); await ev(() => { window.app.server.failRead = 99; window.app.grid().refreshServerSide() }); await sleep(1200); await st('2 取り直し失敗'); await S.shot('l-failread')
  await sleep(1500); await st('2 待つ'); await ev(() => { window.app.server.failRead = 0 }); await S.tap(p.locator('.ssg-card-form-back')); await sleep(500); console.log((await p.locator('.ssg-card-form button').allInnerTexts()).slice(-3)); await S.shot('l-failread2')
  const cont = p.locator('.ssg-card-form button', { hasText: '続けて' }); if (await cont.count()) await S.tap(cont); await sleep(300)
  await ev(() => window.app.grid().refreshServerSide()); await sleep(900); await st('2 直った後'); await S.tap(S.main()); await sleep(1300); console.log('  diff', diff(R0, await srv()))
  r.check('コンソール 0', S.errors.length === 0, S.errors)
})