// タブレット(タッチ + マウス)・PC のマウス・touch=0
import { launch, open, sleep, diffRows, Report, devices } from './lib.mjs'
const R = new Report('09-mouse'); const b = await launch()
const vis = (h) => h.filter((x) => x.vis !== 'hidden' && x.disp !== 'none' && x.op !== '0' && x.w > 0)
{ console.log('-- タブレット 1024 タッチ + マウス')
  const s = await open(b, { device: { viewport: { width: 1024, height: 768 }, hasTouch: true, isMobile: false, deviceScaleFactor: 1 } }); const base = await s.rows()
  let c = await s.show('E5', 'counted'); await s.tap(c.x, c.y); await sleep(450); R.check('指: つまみが出る', vis(await s.handles()).length > 0, String(vis(await s.handles()).length))
  await s.longPress(c.x, c.y); R.check('指: バー', !!(await s.bar())); await s.shot('09-tablet-bar'); await s.pressBar('ほかの操作'); await sleep(300); await s.shot('09-tablet-sheet'); await s.tap(500, 12); await sleep(300); R.check('シートを閉じる', !(await s.sheet()))
  const m = s.page.mouse; c = await s.cell('E3', 'counted'); await m.click(c.x, c.y); await sleep(450)
  R.check('マウスで選ぶとつまみは消える', vis(await s.handles()).length === 0, JSON.stringify(vis(await s.handles()).map((x) => x.cls))); await s.shot('09-tablet-mouse')
  await m.click(c.x, c.y, { button: 'right' }); await sleep(300)
  R.check('右クリックは今までのメニュー', (await s.page.locator('.ssg-menu-panel, [role=menu]').count()) > 0 && !(await s.bar()) && !(await s.sheet()), String(await s.page.locator('[role=menu]').count())); await s.shot('09-tablet-context')
  await s.page.keyboard.press('Escape'); await sleep(200)
  // マウスでドラッグ選択
  const c2 = await s.cell('E6', 'counted'); await m.move(c.x, c.y); await m.down(); await m.move(c2.x, c2.y, { steps: 6 }); await m.up(); await sleep(200)
  R.check('マウスのドラッグで範囲', (await s.selection()).includes('"row":5'), await s.selection())
  // マウスのフィルハンドル
  const fh = await s.rect('.ssg-fill-handle'); R.check('マウスのフィルハンドルの四角', !!fh && fh.w > 0, JSON.stringify(fh && [fh.w, fh.h]))
  await m.click(c.x, c.y); await s.page.keyboard.type('9'); await s.page.keyboard.press('Enter'); await sleep(200)
  R.check('キーで打つ', diffRows(base, await s.rows()).join() === 'E3.counted: null→9', diffRows(base, await s.rows()).join())
  // 指に戻す
  c = await s.cell('E7', 'counted'); await s.tap(c.x, c.y); await sleep(450); R.check('指に戻るとつまみが出る', vis(await s.handles()).length > 0)
  // 指の長押し中にマウスを動かす
  await s.send('touchStart', [{ x: c.x, y: c.y }]); await m.move(700, 300, { steps: 5 }); await sleep(650); await s.send('touchEnd', []); await sleep(300); console.log('   長押し中にマウスが動く: bar=', !!(await s.bar()))
  R.check('例外・警告なし', s.errors.length === 0, s.errors.join(' | ').slice(0, 400)); await s.context.close() }
{ console.log('-- PC(タッチなし)touch=1')
  const s = await open(b, { device: { viewport: { width: 1280, height: 800 } } }); const m = s.page.mouse; let c = await s.show('E5', 'counted'); await m.click(c.x, c.y); await sleep(400)
  R.check('つまみなし', (await s.handles()).length === 0); await m.click(c.x, c.y, { button: 'right' }); await sleep(300); R.check('今までのメニュー', (await s.page.locator('[role=menu]').count()) > 0 && !(await s.bar())); await s.page.keyboard.press('Escape')
  const js = await s.page.evaluate(() => performance.getEntriesByType('resource').map((e) => e.name).filter((n) => /ouch/.test(n))); R.check('指の部品を読まない', js.length === 0, js.join())
  R.check('例外・警告なし', s.errors.length === 0, s.errors.join(' | ').slice(0, 400)); await s.context.close() }
for (const tab of ['east', 'west']) { console.log('-- iPhone 13 touch=0 ' + tab)
  const s = await open(b, { query: '?touch=0', tab }); const P = tab === 'east' ? 'E' : 'W'; const base = await s.rows()
  let c = await s.show(P + 5, 'counted'); await s.tap(c.x, c.y); await sleep(450); R.check('つまみなし', vis(await s.handles()).length === 0)
  await s.longPress(c.x, c.y); await sleep(300); const menu = await s.page.locator('[role=menu]').count(); console.log('   長押し: menu=', menu, 'bar=', !!(await s.bar())); R.check('バーは出ない', !(await s.bar())); await s.shot('09-touch0-long-' + tab)
  await s.tap(60, 18); await sleep(200); await s.doubleTap(c.x, c.y); console.log('   ダブルタップ: ', await s.page.evaluate(() => document.activeElement.tagName + ' ' + getComputedStyle(document.activeElement).fontSize)); await s.page.keyboard.press('Escape')
  R.check('値は同じ', diffRows(base, await s.rows()).length === 0); R.check('例外・警告なし', s.errors.length === 0, s.errors.join(' | ').slice(0, 400)); await s.context.close() }
{ console.log('-- TA1-02 マウス・狭い画面・touch=0 で右端の列のフィル')
  const s = await open(b, { device: { viewport: { width: 390, height: 664 } }, query: '?touch=0' }); const m = s.page.mouse; const c = await s.show('E3', 'counted'); await m.click(c.x, c.y); await s.page.keyboard.type('1'); await s.page.keyboard.press('Enter'); await m.click(c.x, c.y); await sleep(200)
  const f = await s.rect('.ssg-fill-handle'); const t = await s.cell('E6', 'counted'); const before = await s.scroll(); await m.move(f.x, f.y); await m.down(); await m.move(f.x, t.y, { steps: 10 }); await sleep(300); await m.up(); await sleep(400)
  const o = await s.rect('.ssg-fill-options'); console.log('   埋めたあとのボタン', JSON.stringify(o && [o.left, o.right, o.top]), 'スクロール', before.scrollLeft, '→', (await s.scroll()).scrollLeft, '四角', f.left, f.right); await s.shot('09-ta102-mouse')
  await s.context.close() }
R.end(); await b.close()
