// カードで「+ フィルターを追加…」を選んだ後の状態(見えない画面が開いたままになるか)と、掛かっている条件の編集
import { launch, open, sleep, Report } from './lib.mjs'
const b = await launch(); const R = new Report('c44')
{ const s = await open(b, {}); await s.tap(s.page.getByRole('button', { name: /絞り込み/ })); await sleep(600)
  await s.page.locator('.ssg-toolpanel select').selectOption({ label: '区分' }); await sleep(900); console.log('AE', await s.page.evaluate(() => document.activeElement.outerHTML.slice(0, 120)))
  await s.tap(s.page.locator('.ssg-toolpanel').getByRole('button', { name: /閉じる|×/ }).first()); await sleep(500); console.log('panel', await s.page.locator('.ssg-toolpanel').count(), await s.page.locator('.ssg-toolpanel').isVisible().catch(() => null))
  await s.tap(s.card('K000005')); await sleep(600); const o1 = await s.formOpen(); if (!o1) { await s.tap(s.card('K000005')); await sleep(600) } console.log('カードが開いたか 1 回目', o1, '2 回目まで', await s.formOpen()); R.check('その後カードを 1 回押すと開く', o1); await s.context.close() }
{ const s = await open(b, { pc: true, query: '?mode=cards' }); await s.page.getByRole('button', { name: /絞り込み/ }).click(); await sleep(500)
  await s.page.locator('.ssg-toolpanel select').selectOption({ label: '区分' }); await sleep(700); await s.page.keyboard.press('Escape'); await sleep(300); await s.page.keyboard.press('Escape'); await sleep(300); console.log('Esc 2 回', await s.page.evaluate(() => [document.activeElement.className, [...document.querySelectorAll('[role=dialog]')].filter(e => e.offsetParent !== null || getComputedStyle(e).visibility !== 'hidden').length])); await s.context.close() }
{ const s = await open(b, {}) // 掛かっている条件を直す(パネルの行 → 編集)
  await s.page.evaluate(() => window.app.main.grid().applyState({ filters: { columnFilters: { category: { kind: 'set', mode: 'include', values: ['工具'] } } } })); await sleep(400); await s.shot('44-applied')
  await s.tap(s.page.getByRole('button', { name: /絞り込み/ })); await sleep(600); await s.shot('44-panel'); console.log((await s.page.locator('.ssg-toolpanel').innerHTML()).match(/<button[^>]*>/g))
  await s.tap(s.page.getByRole('button', { name: '区分 のフィルターを編集' })); await sleep(900); R.check('掛かっている条件の編集画面が開く', (await s.page.locator('.ssg-filter-popover').count()) === 1); await s.context.close() }
R.end(); await b.close()