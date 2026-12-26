// 狭い画面のツールパネル: 「列」「並び替え」「フィルター」のタブで画面の外に出る操作
import { launch, open, sleep } from './lib.mjs'
const b = await launch()
for (const v of ['cards', 'table']) for (const w of [320, 360]) {
  const t = await open(b, { query: 'view=' + v, viewport: { width: w, height: 640 } })
  await t.tapEl(t.page.locator('.ssg-root button').filter({ hasText: /絞り込み/ }).first()); await sleep(500)
  for (const tab of ['列', '並び替え', 'フィルター']) {
    await t.page.evaluate((x) => [...document.querySelectorAll('.ssg-toolpanel [role=tab], .ssg-toolpanel button')].find((e) => e.textContent.trim() === x).click(), tab); await sleep(400)
    if (tab === 'フィルター') { const sel = t.page.locator('.ssg-toolpanel select').first(); await sel.selectOption({ label: '測定値' }).catch((e) => console.log(e.message.slice(0, 200))); await sleep(500) }
    if (tab === '並び替え') { const sel = t.page.locator('.ssg-toolpanel select').first(); if (await sel.count()) await sel.selectOption({ label: '測定値' }).catch((e) => console.log(e.message.slice(0, 200))); await sleep(500) }
    console.log(v, w, tab, await t.page.evaluate(() => [...document.querySelectorAll('.ssg-toolpanel button, .ssg-toolpanel input, .ssg-toolpanel select, .ssg-popover button, .ssg-popover input')].filter((e) => { const r = e.getBoundingClientRect(); return r.width && (r.left < 0 || r.right > innerWidth) }).map((e) => (e.getAttribute('aria-label') || e.textContent || e.className).slice(0, 24) + ' ' + Math.round(e.getBoundingClientRect().left) + '-' + Math.round(e.getBoundingClientRect().right)).slice(0, 8)))
    await t.shot(`07-${v}${w}-${tab === '列' ? 'col' : tab === '並び替え' ? 'sort' : 'filter'}`)
  }
  await t.context.close()
}
await b.close()