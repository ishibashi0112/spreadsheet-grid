import { launch, open, shot, marks, bar, sheet, tapBtn, done, sel, sleep, check } from './lib.mjs'
const b = await launch()
const { page, f } = await open(`tab=${process.env.TAB ?? 'sales'}&${process.env.Q ?? ''}`, { dark: !!process.env.DARK })
const D = process.env.DARK ? 'dark-' : ''
await shot(page, D + 'sales-0')
const info = await page.evaluate(() => [...document.querySelectorAll('.ssg-body-row')].slice(0, 8).map((r) => [r.dataset.pane, r.dataset.rowKey, r.className, [...r.querySelectorAll('.ssg-body-cell')].map((c) => c.getAttribute('data-ssg-col-key') + '=' + c.innerText).join(',')]))
console.log(info)
// グループの開閉のボタンを指で
const tg = await page.evaluate(() => [...document.querySelectorAll('.ssg-body-row button')].slice(0, 4).map((e) => { const b = e.getBoundingClientRect(); return { x: b.x + b.width / 2, y: b.y + b.height / 2, w: b.width, h: b.height, l: e.getAttribute('aria-label'), c: e.className } })); console.log(tg)
await f.tap(tg[0]); await sleep(400); await shot(page, D + 'sales-1'); console.log(await page.evaluate(() => [...document.querySelectorAll('.ssg-body-row')].slice(0, 6).map((r) => [r.dataset.pane, r.dataset.rowKey, r.innerText.replace(/\s+/g, ' ')])))
console.log(page.msgs)
await done(b)
