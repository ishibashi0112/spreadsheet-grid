// /lazy: 後から届く部品を遅らせて、届く前に触る
import { launch, open, shot, cellAt, marks, bar, sheet, tapBtn, done, sel, sleep, rows, diff, check } from './lib.mjs'
const b = await launch(); const tab = process.env.TAB ?? 'lazy'; const D = Number(process.env.D ?? 2500)
const mk = async (delayOf) => {
  const ctxPage = await open(`tab=${tab}`, { viewport: { width: 390, height: 844 }, wait: false, base: 'about:blank#' })
  const { page } = ctxPage; page.loaded = []
  await page.route('**/*', async (r) => { const u = r.request().url(); const n = u.split('/').pop(); const d = delayOf(n); page.loaded.push(n + (d ? `(+${d})` : '')); if (d) await sleep(d); await r.continue().catch(() => {}) })
  await page.goto('http://127.0.0.1:7130/?tab=' + tab)
  return ctxPage
}
const st = (page) => page.evaluate(() => ({ cells: document.querySelectorAll('.ssg-body-cell').length, touchRoot: !!document.querySelector('.ssg-root--touch'), ref: !!window.__t.shift?.grid?.(), handles: [...document.querySelectorAll('.ssg-touch-handle-mark')].filter((e) => getComputedStyle(e).visibility !== 'hidden').length, bar: !!document.querySelector('.ssg-touch-bar') }))
// 1: 最初の描画に効く部品はすぐ、指・メニュー・フィルの部品だけ遅らせる
const LATE = { all: /^(touch|TouchLayer|contextMenu|standardContextMenu|fillHandle|localeTextTouch)/, layer: /^(TouchLayer|localeTextTouch)/, menu: /^(contextMenu|standardContextMenu)/, touch: /^(touch-|TouchLayer)/ }
for (const [name, re] of Object.entries(LATE)) { const { page, f, ctx } = await mk((n) => (re.test(n) ? D : 0)); const t0 = Date.now(); console.log('--- 遅らせる: ' + name)
  await page.waitForFunction(() => window.__t?.shift?.grid?.(), null, { timeout: 9000 }); await sleep(150); console.log('  使えるようになった', Date.now() - t0, 'ms', JSON.stringify(await st(page)))
  const r0 = await rows(page); await page.evaluate(() => document.querySelector('.ssg-scroll-container').scrollTo(240, 0)); await sleep(200)
  const c = await cellAt(page, 4, 'd3'); await f.tap(c); console.log('  届く前のタップ', await sel(page), JSON.stringify(await st(page))); await f.press(c); console.log('  届く前の長押し', JSON.stringify(await st(page)), await page.evaluate(() => [...document.querySelectorAll('[role=menu]')].length)); await shot(page, 'lazy-' + name)
  await f.drag(c, { x: c.x, y: c.y + 1 }, { steps: 1 }); await sleep(Math.max(0, D * 2 + 800 - (Date.now() - t0))); console.log('  届いた後', JSON.stringify(await st(page)), await sel(page), await page.evaluate(() => [...document.querySelectorAll('[role=menu]')].length)); check('値は変わらない', diff(r0, await rows(page)).length === 0)
  if (await bar(page)) { await page.keyboard.press('Escape'); await sleep(200) }
  await f.press(await cellAt(page, 6, 'd3')); check('届いた後の長押しでバー', !!(await bar(page)), await st(page)); check('コンソール', page.msgs.length === 0, page.msgs); await ctx.close() }
// 2: 編集を開いた / 指を置いたまま届く
{ const { page, f, ctx } = await mk((n) => (LATE.all.test(n) ? D : 0)); await page.waitForFunction(() => window.__t?.shift?.grid?.()); await sleep(150); await page.evaluate(() => document.querySelector('.ssg-scroll-container').scrollTo(330, 0)); await sleep(200); const r0 = await rows(page)
  await f.dtap(await cellAt(page, 4, 'd5')); await page.keyboard.press('Control+A'); await page.keyboard.type('10:00-'); await sleep(D * 2 + 500); const a = await page.evaluate(() => [document.activeElement.tagName, document.activeElement.value, !!document.querySelector('.ssg-root--touch')]); check('届いても打ちかけが残る', a[1] === '10:00-' && a[2], a); await page.keyboard.type('19:00'); await f.tap(await cellAt(page, 6, 'd5')); await sleep(200); check('続けて打って確定', JSON.stringify(diff(r0, await rows(page))).includes('10:00-19:00'), diff(r0, await rows(page))); await ctx.close() }
{ const { page, f, ctx } = await mk((n) => (LATE.all.test(n) ? 900 : 0)); await page.waitForFunction(() => window.__t?.shift?.grid?.()); await page.evaluate(() => document.querySelector('.ssg-scroll-container').scrollTo(240, 0)); await sleep(100); const c = await cellAt(page, 5, 'd3'); await f.down(c); await sleep(2600); console.log('  指を置いたまま届いた', JSON.stringify(await st(page)), await sel(page)); await f.up(); await sleep(300); await f.press(c); check('離した後の長押し', !!(await bar(page))); await ctx.close() }
// 3: 指の部品の読み込みに失敗
{ const { page, f, ctx } = await mk(() => 0); await ctx.close(); const o = await open(`tab=${tab}`, { viewport: { width: 390, height: 844 }, wait: false, base: 'about:blank#' }); let fails = 0; await o.page.route(/\/(touch-|TouchLayer)/, (r) => { fails++; return r.abort() }); await o.page.goto('http://127.0.0.1:7130/?tab=' + tab); await o.page.waitForFunction(() => window.__t?.shift?.grid?.(), null, { timeout: 9000 }).catch(() => {}); await sleep(3000); console.log('  失敗', fails, JSON.stringify(await st(o.page)), o.page.msgs.slice(0, 4)); await shot(o.page, 'lazy-fail'); const c = await cellAt(o.page, 4, 'note'); if (c) { await o.f.tap(c); await o.f.press(c); console.log('  失敗の後のタップと長押し', await sel(o.page), JSON.stringify(await st(o.page))) } }
await done(b)
