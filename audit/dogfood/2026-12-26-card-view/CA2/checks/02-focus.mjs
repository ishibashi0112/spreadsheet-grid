// 読み込み直後のフォーカス
import { run, open, sleep } from './lib.mjs'
await run('02-focus', async (b, r) => {
  for (const q of ['?screen=quotes&view=cards', '?screen=quotes&view=table', '?screen=orders&view=cards', '?screen=quotes&view=cards&nostrict']) {
    const S = await open(b, q)
    const f = await S.page.evaluate(() => { const a = document.activeElement; return a.tagName + '.' + a.className + '|' + getComputedStyle(document.querySelector('.ssg-shell') ?? document.body, '::after').outline + '|' + getComputedStyle(document.querySelector('.ssg-shell') ?? document.body, '::after').boxShadow })
    r.check(q + ' body のまま', f.startsWith('BODY'), f); await S.context.close()
  }
  // アプリの入力欄にフォーカスがあるとき
  const S = await open(b, '?screen=quotes&view=table')
  await S.page.evaluate(() => { const i = document.createElement('input'); i.id = 'mine'; document.body.prepend(i); i.focus(); window.app.setView('cards') })
  await sleep(500)
  r.check('アプリの入力欄のフォーカスを奪わない', await S.page.evaluate(() => document.activeElement.id === 'mine'))
  await S.page.evaluate(() => { document.activeElement.blur(); window.app.setView('table') }); await sleep(300)
  await S.page.evaluate(() => window.app.setView('cards')); await sleep(500)
  r.check('表→カードで body のまま', await S.page.evaluate(() => document.activeElement === document.body), await S.page.evaluate(() => document.activeElement.className))
})