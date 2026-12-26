import { run, open, sleep, devices, diff } from './lib.mjs'
const PC = devices['Desktop Chrome']
const act = (p) => p.evaluate(() => { const e = document.activeElement; const f = e.closest?.('[data-ssg-card-field]'); return `${e.tagName}${e.type ? ':' + e.type : ''}.${String(e.className).split(' ')[0]} [${f?.dataset.ssgCardField ?? ''}] "${e.getAttribute('aria-label') ?? e.textContent?.slice(0, 20) ?? ''}"` })
await run('40-pc', async (b, r) => {
  const S = await open(b, '?screen=quotes&view=cards', { device: PC, viewport: { width: 1280, height: 800 } }); const p = S.page; const k = (x) => p.keyboard.press(x).then(() => sleep(120))
  const before = await S.rows()
  await p.locator('.ssg-shell').first().focus()
  await k('ArrowDown'); console.log('↓1', await act(p), await p.locator('.ssg-card--active').getAttribute('data-row-key').catch(() => 'なし'))
  await k('ArrowDown'); console.log('↓2', await p.evaluate(() => [...document.querySelectorAll('.ssg-card')].filter((e) => /active/.test(e.className)).map((e) => e.dataset.rowKey)))
  await S.shot('pc-1'); await k('Enter'); await sleep(400)
  r.check('Enter で編集画面', await S.form().count() === 1, await S.title()); await S.shot('pc-2')
  console.log('開いた直後のフォーカス', await act(p))
  const seq = []; for (let i = 0; i < 32; i++) { await k('Tab'); seq.push(await act(p)) } console.log('Tab の順\n  ' + seq.join('\n  '))
  await S.shot('pc-3')
  // 名前へ行って打つ
  await p.evaluate(() => document.querySelector('[data-ssg-card-field="qty"] input')?.focus()); await k('Control+a'); await p.keyboard.type('7'); await k('Enter'); console.log('Enter の後', await act(p), await S.title())
  const key = await p.evaluate(() => window.app.log.length)
  await k('Control+Enter'); await sleep(500); console.log('Ctrl+Enter の後', await S.title(), await act(p), diff(before, await S.rows()))
  await k('Escape'); await sleep(400); r.check('Esc で一覧', await S.form().count() === 0); console.log('戻った後', await act(p), await p.evaluate(() => [...document.querySelectorAll('.ssg-card')].filter((e) => /active/.test(e.className)).map((e) => e.dataset.rowKey)))
  await k('Control+z'); await sleep(200); r.check('Ctrl+Z で戻る', diff(before, await S.rows()).length === 0, diff(before, await S.rows())); await k('Control+y'); console.log('やり直す', diff(before, await S.rows()))
  const tree = await p.locator('.ssg-shell').first().ariaSnapshot(); console.log(tree.slice(0, 900))
  console.log('コンソール', S.errors)
})