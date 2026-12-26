// 表がページの下のほうにあるページ: 開いただけでページが表まで飛ぶか(カード / 表)+ 2 つの表 + ダイアログの中の自分の欄
import { launch, open, sleep, Report } from './lib.mjs'
const b = await launch(); const R = new Report('c03')
for (const mode of ['table', 'cards']) { const s = await open(b, { query: `?below=1&mode=${mode}` }); const y = await s.page.evaluate(() => scrollY); R.check(`${mode}: 開いただけではスクロールしない`, y === 0, 'scrollY=' + y); await s.context.close() }
{ // 検索欄に打ちながら回転(幅が変わって表 → カード)
  const s = await open(b, { viewport: { width: 844, height: 390 } }); await s.tap('.ssg-bar-input'); await s.page.keyboard.type('結', { delay: 20 }); await s.page.setViewportSize({ width: 390, height: 664 }); await sleep(700); await s.page.keyboard.type('束', { delay: 20 }); await sleep(500)
  R.check('検索欄に打っている途中で縦に戻しても続けて打てる', (await s.page.locator('.ssg-bar-input').inputValue()) === '結束', [await s.page.locator('.ssg-bar-input').inputValue(), await s.page.evaluate(() => document.activeElement.className)]); await s.context.close() }
{ // カードの表が後から出る画面で、自分の入力欄(登録フォームなど)に打っている
  const s = await open(b, {}); await s.opt('mounted', false); await sleep(300); await s.page.evaluate(() => { const i = document.createElement('input'); i.id = 'mine'; document.body.prepend(i); i.focus() }); await s.page.keyboard.type('AB'); await s.opt('mounted', true); await sleep(500); await s.page.keyboard.type('CD')
  R.check('自分の欄に打っている間にカードの表が出ても打ち続けられる', (await s.page.evaluate(() => document.getElementById('mine').value)) === 'ABCD', await s.page.evaluate(() => [document.getElementById('mine').value, document.activeElement.className])); await s.context.close() }
R.end(); await b.close()