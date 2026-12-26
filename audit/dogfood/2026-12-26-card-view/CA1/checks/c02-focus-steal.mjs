// カード表示の表を描いただけ / 表 → カードへ替えただけで、グリッドがフォーカスを取るか
import { launch, open, sleep, Report } from './lib.mjs'
const b = await launch()
const R = new Report('c02')
const active = (s) => s.page.evaluate(() => { const a = document.activeElement; return a.tagName + '.' + (a.className || a.id).toString().slice(0, 40) })
{
  const s = await open(b, { query: '?mode=table' })
  await s.page.evaluate(() => {
    window.focusLog = []
    const orig = HTMLElement.prototype.focus
    HTMLElement.prototype.focus = function (...a) { window.focusLog.push({ el: this.className, stack: new Error().stack.split('\n').slice(2, 6).join(' | ') }); return orig.apply(this, a) }
    const i = document.createElement('input'); i.id = 'mine'; document.body.prepend(i); i.focus({ preventScroll: true })
  })
  console.log('自分の入力欄へ:', await active(s))
  await s.opt('mode', 'cards'); await sleep(900)
  const a = await active(s)
  R.check('表 → カードへ替えても自分の入力欄のまま', a.startsWith('INPUT.mine'), a)
  console.log(JSON.stringify(await s.page.evaluate(() => window.focusLog), null, 1))
  await s.context.close()
}
{
  const s = await open(b, { query: '?mode=table' })
  await s.opt('mode', 'cards'); await sleep(900)
  const a = await active(s); R.check('何も押さずに 表 → カード: フォーカスは body のまま', a.startsWith('BODY'), a)
  await s.context.close()
}
{ const s = await open(b, {}); const a = await active(s); R.check('最初からカード: フォーカスは body のまま', a.startsWith('BODY'), a); await s.context.close() }
R.end(); await b.close()