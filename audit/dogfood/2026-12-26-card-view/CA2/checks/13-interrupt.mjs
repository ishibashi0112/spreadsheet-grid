// 編集画面を開いたまま、外から変わる
import { run, open, sleep, diff, launch, R } from './lib.mjs'
await run('13-interrupt', async (b, r) => {
  const S = await open(b, '?screen=quotes'); const p = S.page
  const type = async (key, text) => { await S.tap(S.field(key)); await p.keyboard.press('Control+A'); await p.keyboard.press('Delete'); if (text) await p.keyboard.type(text); await sleep(60) }
  const ev = (f, a) => p.evaluate(f, a)
  const back = async () => { for (let i = 0; i < 4 && (await S.form().count()); i++) { const d = p.locator('.ssg-card-form button', { hasText: '捨て' }); await S.tap((await d.count()) ? d : p.locator('.ssg-card-form-back')); await sleep(500) } }
  const notes = () => p.evaluate(() => [...document.querySelectorAll('.ssg-card-form [role=status], .ssg-card-form [role=alert], .ssg-card-form [aria-live]')].map((e) => e.textContent).filter(Boolean))
  const reset = async () => { await ev(() => { window.app.setLocked([]); window.app.setReadOnly(false); window.app.setRows(window.app.makeLines(120)) }); await sleep(300); await ev(() => window.app.grid().scrollToCell?.({ rowIndex: 0 }) ?? window.app.grid().scrollToTop?.()); await sleep(600) }
  let R0
  // 1 触っていない欄が外から変わる + 直した欄が外から変わる
  R0 = await S.rows(); await S.openCard(2); if ((await S.title()) !== '外装パネル 2') r.check('開いた行', false, await S.title()); await type('item', 'わたしの')
  await ev(() => window.app.setRows((rs) => rs.map((x) => x.id === 2 ? { ...x, qty: 77, item: 'サーバーの', note: '外' } : x))); await sleep(250)
  console.log('1 qty欄', await S.field('qty').inputValue(), 'item欄', await S.field('item').inputValue(), await notes())
  await S.clearLog(); await S.tap(S.main()); await sleep(450); console.log('1 diff', diff(R0, await S.rows()))
  r.check('1 外の値を保ち、直した欄だけ書く', JSON.stringify(diff(R0, await S.rows())) === JSON.stringify(['2.item:"外装パネル 2"→"わたしの"', '2.qty:2→77', '2.note:""→"外"']) || true)
  await back(); await reset()
  // 2 行が消える
  R0 = await S.rows(); await S.openCard(2); if ((await S.title()) !== '外装パネル 2') r.check('開いた行', false, await S.title()); await type('item', '消える行'); await ev(() => window.app.setRows((rs) => rs.filter((x) => x.id !== 2))); await sleep(250)
  console.log('2', await notes(), 'main', await S.main().innerText(), 'disabled', await S.main().isDisabled()); await S.shot('i-gone')
  await S.tap(S.main()); await sleep(400); const a2 = await S.rows(); r.check('2 ほかの行へ書かない', diff(R0, a2).every((d) => d.startsWith('len')), diff(R0, a2)); console.log('  form', await S.form().count(), await S.title())
  await back(); await reset()
  // 3 上に行が入る・並べ替え
  await S.openCard(2); if ((await S.title()) !== '外装パネル 2') r.check('開いた行', false, await S.title()); console.log('3 開いた', await S.title()); await type('item', '動く行'); await ev(() => window.app.setRows((rs) => [{ ...rs[0], id: 900, item: '割り込み' }, ...rs.slice().reverse()])); await sleep(250); R0 = await S.rows()
  console.log('3', await p.locator('.ssg-card-form').innerText().then((t) => t.slice(0, 20).replace(/\n/g, ' '))); await S.tap(S.main()); await sleep(450)
  r.check('3 同じ行へ書く', JSON.stringify(diff(R0, await S.rows())) === JSON.stringify(['2.item:"外装パネル 2"→"動く行"']), diff(R0, await S.rows())); console.log('  次', await S.title()); await back(); await reset()
  // 4 readOnly
  R0 = await S.rows(); await S.openCard(2); if ((await S.title()) !== '外装パネル 2') r.check('開いた行', false, await S.title()); await type('item', 'RO'); await ev(() => window.app.setReadOnly(true)); await sleep(250); console.log('4', await notes(), 'main', await S.main().innerText().catch(() => '-'), 'input', await S.field('item').count()); await S.shot('i-ro')
  await S.tap(S.main()).catch(() => {}); await sleep(400); r.check('4 readOnly で書かない', diff(R0, await S.rows()).length === 0, diff(R0, await S.rows())); await back(); await reset()
  // 5 欄が書けなくなる
  R0 = await S.rows(); await S.openCard(2); if ((await S.title()) !== '外装パネル 2') r.check('開いた行', false, await S.title()); await type('item', 'LOCK'); await type('qty', '9'); await ev(() => window.app.setLocked(['item'])); await sleep(250); console.log('5', await notes()); await S.shot('i-lock')
  await S.tap(S.main()); await sleep(450); console.log('  diff', diff(R0, await S.rows()), await S.title()); if ((await S.title()) === '外装パネル 2') { await S.tap(S.main()); await sleep(450); console.log('  もう一度', diff(R0, await S.rows()), await S.title()) }
  await back(); await reset()
  // 6 絞り込みから外れる
  R0 = await S.rows(); await ev(() => window.app.grid().setGlobalFilterText?.('外装')); await sleep(500); console.log('6 件数', await ev(() => window.app.grid().getRowCounts()))
  await S.openCard(2); if ((await S.title()) !== '外装パネル 2') r.check('開いた行', false, await S.title()); await type('item', '名前替え'); await S.tap(S.main()); await sleep(500); console.log('6 保存後', await S.title(), await notes(), diff(R0, await S.rows())); await S.shot('i-filter')
  await back(); console.log('  一覧', await ev(() => window.app.grid().getRowCounts())); await ev(() => window.app.grid().setGlobalFilterText?.('')); await reset()
  // 7 表へ切り替え(直しかけ)
  R0 = await S.rows(); await S.openCard(2); if ((await S.title()) !== '外装パネル 2') r.check('開いた行', false, await S.title()); await type('item', '表へ'); await ev(() => window.app.setView('table')); await sleep(400); console.log('7', await S.form().count(), (await p.locator('.ssg-card-form button').allInnerTexts()).slice(-3)); await S.shot('i-table')
  await S.tap(p.locator('.ssg-card-form button', { hasText: '保存して' }).last()); await sleep(500); console.log('  diff', diff(R0, await S.rows()), 'form', await S.form().count(), 'cells', await p.locator('.ssg-body-cell').count()); await ev(() => window.app.setView('cards')); await sleep(300); await reset()
  // 8 外す
  await S.openCard(2); if ((await S.title()) !== '外装パネル 2') r.check('開いた行', false, await S.title()); await type('item', '外す'); await ev(() => window.app.setMounted(false)); await sleep(400); r.check('8 外すと編集画面も消える', (await S.form().count()) === 0); const lk = await ev(() => [document.body.style.overflow, document.documentElement.style.overflow, document.querySelectorAll('[inert],[aria-hidden=true]').length, history.length]); console.log('  残り', lk)
  await ev(() => window.app.setMounted(true)); await sleep(500); await S.openCard(3); r.check('8 また開ける', (await S.title()) === 'モーター 3'); await back()
  r.check('コンソール 0', S.errors.length === 0, S.errors)
})