// ツールパネルの「+ フィルターを追加…」で列を選ぶ → 何が出るか(cards / table)
import { launch, open, sleep, BASE } from './lib.mjs'
const b = await launch()
for (const [v, col, extra] of [['cards', '状態', ''], ['cards', '測定値', ''], ['cards', '設備名', '&entry=lazy'], ['table', '状態', ''], ['table', '測定値', '']]) {
  const t = await open(b, { query: 'view=' + v + extra })
  await t.tapEl(t.page.locator('.ssg-root button').filter({ hasText: /絞り込み/ }).first()); await sleep(600)
  const sel = t.page.locator('.ssg-toolpanel select').first()
  const before = await t.page.evaluate(() => document.body.innerText.length)
  await sel.selectOption({ label: col }); 
  for (const ms of [300, 1500]) { await sleep(ms); console.log(v, col, ms, await t.page.evaluate(() => ({ sel: document.querySelector('.ssg-toolpanel select')?.value, panels: [...document.querySelectorAll('.ssg-popover, [role=dialog]')].map((x) => { const r = x.getBoundingClientRect(); return x.className.slice(0, 50) + ` ${Math.round(r.left)},${Math.round(r.top)} ${Math.round(r.width)}x${Math.round(r.height)} ` + x.innerText.replace(/\n/g, '|').slice(0, 90) }), focus: document.activeElement?.className }))) }
  await t.shot('11-' + v + (col === '状態' ? 'st' : 'me')); console.log(t.errors); await t.context.close()
}
await b.close()