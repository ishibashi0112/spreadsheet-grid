// ツールパネルの「+ フィルターを追加…」で列を選ぶと、その列のフィルター画面が開くか(カード / 表、iPhone / PC)
import { launch, open, sleep, Report } from './lib.mjs'
const b = await launch(); const R = new Report('c43')
for (const pc of [false, true]) for (const mode of ['table', 'cards']) for (const label of ['区分', '帳簿の数', '確認日']) {
  const s = await open(b, { pc, query: `?mode=${mode}` })
  const f = s.page.getByRole('button', { name: /絞り込み/ }); if (await f.count()) { pc ? await f.first().click() : await s.tap(f) } else { await s.page.evaluate(() => window.app.main.grid().openToolPanel?.('filters')) }
  await sleep(600); if (!(await s.page.locator('.ssg-toolpanel select').count())) { console.log('panel なし', mode, pc); await s.context.close(); continue }
  await s.page.locator('.ssg-toolpanel select').first().selectOption({ label }); await sleep(1200)
  const dlg = await s.page.evaluate(() => [...document.querySelectorAll('[role=dialog]')].map(e => e.className.slice(0, 60)))
  R.check(`${pc ? 'PC' : '指'} ${mode} ${label}: フィルター画面が開く`, dlg.some(d => !/toolpanel/.test(d)), dlg); if (label === '区分') await s.shot(`43-${pc ? 'pc' : 'ph'}-${mode}`); await s.context.close() }
R.end(); await b.close()