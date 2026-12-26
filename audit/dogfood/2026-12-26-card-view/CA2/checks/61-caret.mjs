import { run, open, sleep, devices, diff } from './lib.mjs'
await run('61-caret', async (b, r) => {
  for (const d of ['iPhone 13', 'Pixel 7']) for (const key of ['price', 'item']) {
    const S = await open(b, '?screen=quotes&view=cards', { device: devices[d] }); const p = S.page; await S.openCard(2); const f = S.field(key); const v0 = await f.inputValue(); await S.tap(f)
    const c = await f.evaluate((e) => [e.selectionStart, e.selectionEnd, e.value.length]); await p.keyboard.press('Backspace'); r.check(`${d} ${key}: 欄の真ん中を押して 1 字消せる`, (await f.inputValue()) !== v0, { カーソル: c, 値: await f.inputValue() }); await S.context.close()
  }
  // custom を開いたまま主のボタン / Esc の後のフォーカス
  for (const [n, act] of [['保存して次へ', (S) => S.tap(S.main())], ['Esc', (S) => S.page.keyboard.press('Escape')]]) {
    const S = await open(b, '?screen=quotes&view=cards'); const p = S.page; const before = await S.rows(); await S.openCard(2); await S.tap(S.field('qty')); await p.keyboard.press('Control+a'); await p.keyboard.type('5'); await S.tap(S.field('color')); await sleep(400); await act(S); await sleep(500)
    console.log(n, '→', await S.title(), 'panel', await p.locator('[data-ssg-card-panel]').count(), diff(before, await S.rows()), await p.evaluate(() => document.activeElement.className + '|' + (document.activeElement.dataset.ssgCardField ?? ''))); await S.context.close()
  }
  // 見積: 直す前後で絞り込みを Esc
})