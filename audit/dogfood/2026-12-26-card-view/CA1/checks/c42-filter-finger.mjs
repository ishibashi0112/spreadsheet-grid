// 指だけで列フィルターを掛け、並べ替え、外す
import { launch, open, sleep, Report } from './lib.mjs'
const b = await launch(); const R = new Report('c42'); const s = await open(b, {})
const cnt = () => s.page.evaluate(() => window.app.main.grid().getRowCounts().shown)
await s.tap(s.page.getByRole('button', { name: /絞り込み/ })); await sleep(600)
await s.page.locator('.ssg-toolpanel select').selectOption({ label: '区分' }); await sleep(1200); await s.shot('42-a')
console.log(await s.page.evaluate(() => [...document.querySelectorAll('body > *, [role=dialog]')].map(e => e.className + '|' + (e.getAttribute('role') ?? '') + '|' + (e.innerText ?? '').replace(/\n+/g, ' / ').slice(0, 200))))
await s.context.close()
{ const s = await open(b, {}); await s.tap(s.page.getByRole('button', { name: /絞り込み/ })); await sleep(600)
  await s.page.locator('.ssg-toolpanel select').selectOption({ label: '数えた数' }); await sleep(1200); await s.shot('42-b'); await s.context.close() }
{ const s = await open(b, {}); await s.tap(s.page.getByRole('button', { name: /並び替え/ })); await sleep(600); await s.tap(s.page.getByRole('button', { name: /基準を追加/ })); await sleep(600); await s.shot('42-c')
  console.log((await s.page.locator('.ssg-toolpanel').innerText()).replace(/\n+/g, ' / ').slice(0, 300)); await s.context.close() }
R.end(s.errors); await b.close()