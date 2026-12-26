// 戻る・払う・連打・2 本指・グループ・ラベル・ページ・行選択
import { run, open, sleep, diff } from './lib.mjs'
await run('30-gestures', async (b, r) => {
  let S = await open(b, '?screen=quotes'); let p = S.page
  const type = async (key, text) => { await S.tap(S.field(key)); await p.keyboard.press('Control+A'); await p.keyboard.press('Delete'); if (text) await p.keyboard.type(text); await sleep(60) }
  const hist = () => p.evaluate(() => [history.length, location.href])
  // Android の「戻る」= CloseWatcher。Chromium では Esc の経路で CloseWatcher が閉じるので、ここでは Esc のキーで確かめる
  await S.openCard(2); await p.keyboard.press('Escape'); await sleep(600); r.check('Esc で一覧へ', (await S.form().count()) === 0)
  await S.openCard(2); await type('item', '戻るで'); await p.keyboard.press('Escape'); await sleep(500); r.check('直しかけで Esc → 聞く', (await p.locator('.ssg-card-form button', { hasText: '続けて' }).count()) === 1)
  await p.keyboard.press('Escape'); await sleep(400); r.check('聞いている間の Esc は続ける', (await S.form().count()) === 1 && (await p.locator('.ssg-card-form button', { hasText: '続けて' }).count()) === 0 && (await S.field('item').inputValue()) === '戻るで')
  await S.tap(p.locator('.ssg-card-form-back')); await sleep(300); await S.tap(p.locator('.ssg-card-form button', { hasText: '捨て' })); await sleep(500)
  // 連打
  await sleep(300); await S.openCard(1); const R0 = await S.rows(); await type('item', '連打'); await S.clearLog(); const m = await S.main().boundingBox(); for (let i = 0; i < 6; i++) { await S.send('touchStart', [{ x: m.x + 50, y: m.y + 20 }]); await S.send('touchEnd', []); await sleep(60) } await sleep(600)
  r.check('連打: 1 行だけ', JSON.stringify(diff(R0, await S.rows())) === JSON.stringify(['1.item:"フレーム 1"→"連打"']), diff(R0, await S.rows())); console.log('連打の後', await S.title(), (await S.log()).filter((x) => x.t === 'rows').length)
  // 払いながら 2 本目
  await S.send('touchStart', [{ x: 20, y: 300, id: 1 }]); for (let i = 1; i < 8; i++) { await S.send('touchMove', [{ x: 20 + i * 15, y: 300, id: 1 }]); await sleep(16) }
  await S.send('touchStart', [{ x: 125, y: 300, id: 1 }, { x: 300, y: m.y + 20, id: 2 }]); await sleep(40); await S.send('touchEnd', [{ x: 125, y: 300, id: 1 }]); await sleep(40); await S.send('touchEnd', []); await sleep(600)
  const tr = await p.evaluate(() => { const f = document.querySelector('.ssg-card-form'); return f ? [getComputedStyle(f).transform, f.getBoundingClientRect().left] : '閉' }); r.check('2 本指の後も画面がずれない', tr === '閉' || tr[1] === 0, tr); await S.shot('g-2f')
  if (await S.form().count()) { await S.tap(p.locator('.ssg-card-form-back')); await sleep(500) }
  // 縦に流しながら放す → カードが開かない
  await S.drag({ x: 200, y: 600 }, { x: 205, y: 300 }); r.check('縦の払いで開かない', (await S.form().count()) === 0)
  await S.drag({ x: 200, y: 500 }, { x: 60, y: 505 }); r.check('左の払いで何も起きない', (await S.form().count()) === 0)
  r.check('コンソール 0', S.errors.length === 0, S.errors); await S.context.close()
  // グループ
  for (const [q, n] of [['group', 'g'], ['label', 'l'], ['page', 'p'], ['sel', 's'], ['formgrid', 'fg'], ['cls', 'c']]) {
    S = await open(b, '?screen=quotes&' + q); p = S.page; const A = await S.rows(); await S.shot('v-' + n + '1')
    const id = Number(await p.locator('.ssg-card[data-row-key]:not(.ssg-card--label):not(.ssg-card--group)').nth(1).getAttribute('data-row-key')); await S.openCard(id); await S.shot('v-' + n + '2'); await type('item', 'X-' + q); await S.tap(S.main()); await sleep(500)
    const d = diff(A, await S.rows()); r.check(q + ': 1 行だけ書く', d.length === 1 && d[0].startsWith(id + '.item'), d); console.log('  次', await S.title(), (await S.text()).split('\n')[1])
    await S.tap(p.locator('.ssg-card-form-back')); await sleep(500)
    if (q === 'group') { await S.tap(p.locator('.ssg-card--group').first()); await sleep(500); await S.shot('v-g3'); console.log('  グループを閉じた後', (await p.locator('.ssg-card').allInnerTexts()).slice(0, 3)) }
    if (q === 'sel') { await S.tap(p.locator('.ssg-card-check').first()); await S.tap(p.locator('.ssg-card-check').nth(2)); await sleep(200); r.check('  チェックだけで開かない', (await S.form().count()) === 0); console.log('  選んだ', await p.evaluate(() => window.app.grid().getSelectedRows?.().map?.((x) => x.id))) }
    r.check(q + ' コンソール 0', S.errors.length === 0, S.errors); await S.context.close()
  }
})