// キーボードだけ: 範囲を足すキーは無い / Shift+矢印・Shift+Space・Ctrl+Space・Ctrl+A・Esc・Tab・矢印
const { open, cellBox, ctrlClick, ctrlDrag, drag, snapshot, visibleRowKeys } = require('./lib.cjs')
const R = (s) => JSON.stringify(s.ranges) + ' | ' + (s.bar || '').replace(/.*セル /, 'セル ')
;(async () => {
  const { browser, page, logs } = await open('f=excel&n=20000')
  const vis = await visibleRowKeys(page)
  const k = (i) => vis[i].key
  const setup = async () => {
    await drag(page, await cellBox(page, k(0), 'date'), await cellBox(page, k(1), 'dept'))
    await ctrlDrag(page, await cellBox(page, k(4), 'amount'), await cellBox(page, k(5), 'amount'))
  }
  await setup()
  console.log('setup      ', R(await snapshot(page)))
  for (const key of ['Shift+ArrowDown', 'Shift+ArrowRight', 'Shift+ArrowUp', 'Shift+ArrowUp', 'Shift+ArrowUp']) {
    await page.keyboard.press(key)
    console.log(key.padEnd(16), R(await snapshot(page)))
  }
  await page.keyboard.press('Shift+Space'); console.log('Shift+Space     ', R(await snapshot(page)))
  await page.keyboard.press('Control+Space'); console.log('Ctrl+Space      ', R(await snapshot(page)))
  // Shift+F8 (Excel の「選択範囲に追加」) は無いはず
  await setup()
  await page.keyboard.press('Shift+F8'); await page.keyboard.press('ArrowDown')
  console.log('Shift+F8,Down  ', R(await snapshot(page)))
  await setup()
  await page.keyboard.press('Escape'); console.log('Escape          ', R(await snapshot(page)), 'active?', await page.evaluate(() => !!document.querySelector('.ssg-active-cell-overlay')))
  await setup()
  await page.keyboard.press('Tab'); console.log('Tab             ', R(await snapshot(page)))
  await setup()
  await page.keyboard.press('ArrowLeft'); console.log('ArrowLeft       ', R(await snapshot(page)))
  await setup()
  await page.keyboard.press('Control+a'); console.log('Ctrl+A          ', R(await snapshot(page)))
  await setup()
  await page.keyboard.press('Enter'); console.log('Enter           ', R(await snapshot(page)), 'editing?', await page.evaluate(() => document.activeElement?.tagName))
  await page.keyboard.press('Escape')
  await setup()
  await page.keyboard.press('Shift+Enter'); console.log('Shift+Enter     ', R(await snapshot(page)))
  await setup()
  // Shift+クリックで最後の範囲を広げる
  await page.keyboard.down('Shift'); await page.mouse.click(...Object.values(await cellBox(page, k(7), 'owner'))); await page.keyboard.up('Shift')
  console.log('Shift+click     ', R(await snapshot(page)))
  // aria
  const aria = await page.evaluate(() => ({ multi: document.querySelector('[role=grid]').getAttribute('aria-multiselectable'), sel: [...document.querySelectorAll('[role=gridcell][aria-selected=true]')].length, active: document.activeElement?.getAttribute('role') + ' ' + document.activeElement?.className, desc: document.activeElement?.getAttribute('aria-activedescendant') }))
  console.log('aria', JSON.stringify(aria))
  console.log(logs.filter((l) => !l.includes('vite') && !l.includes('DevTools')).join('\n'))
  await browser.close()
})()
