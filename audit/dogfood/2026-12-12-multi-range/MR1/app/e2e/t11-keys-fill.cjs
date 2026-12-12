const L = require('./lib.cjs')
const dump = async (page, from) => {
  const log = await page.evaluate(() => window.__app.log)
  console.log(`  onRowsChange calls: ${log.length - from}`)
  for (const e of log.slice(from)) console.log('  ' + e.diffs.map((d) => `${d.id}.${d.key}: ${JSON.stringify(d.from)} -> ${JSON.stringify(d.to)}`).join('\n  '))
  return log.length
}
const show = async (page, label) => { const s = await L.snapshot(page); console.log(label.padEnd(28), s.ranges.map(L.fmtRange).join(' '), '| active', JSON.stringify(s.active), '| aria', s.selectedCount, '| bar', s.bar.filter((b) => b.startsWith('範囲') || b.includes('セル /')).join(' ')); return s }
const setup = async (page) => { await page.keyboard.press('Escape'); await L.drag(page, ['EX-00001', 'applicant'], ['EX-00002', 'applicant']); await L.drag(page, ['EX-00004', 'date'], ['EX-00005', 'account'], ['Control']) }
;(async () => {
  const { browser, page, logs } = await L.open()
  let n = 0
  await setup(page); await show(page, 'setup')
  await L.click(page, 'EX-00008', 'amount', ['Shift']); await show(page, 'shift+click F8')
  await setup(page); await page.keyboard.press('Shift+ArrowDown'); await show(page, 'shift+down')
  await page.keyboard.press('Shift+ArrowRight'); await show(page, 'shift+right')
  await page.keyboard.press('Shift+Space'); await show(page, 'shift+space')
  await setup(page); await page.keyboard.press('Control+Space'); await show(page, 'ctrl+space')
  await setup(page); await page.keyboard.press('ArrowDown'); await show(page, 'arrow down')
  await setup(page); await page.keyboard.press('Tab'); await show(page, 'tab')
  await setup(page); await page.keyboard.press('Enter'); await show(page, 'enter')
  await setup(page); await page.keyboard.press('Control+a'); await show(page, 'ctrl+a')
  await setup(page); await page.keyboard.press('Escape'); await show(page, 'esc')
  await setup(page); await L.click(page, 'EX-00010', 'dept'); await show(page, 'plain click')
  await setup(page); await L.click(page, 'EX-00004', 'date', ['Control']); await show(page, 'ctrl+click inside range')
  // Ctrl+D (最後の範囲)
  await page.keyboard.press('Escape')
  await L.drag(page, ['EX-00012', 'applicant'], ['EX-00014', 'applicant'])
  await L.drag(page, ['EX-00001', 'account'], ['EX-00003', 'account'], ['Control'])
  await show(page, 'before ctrl+d')
  await page.keyboard.press('Control+d'); await page.waitForTimeout(200)
  n = await dump(page, n)
  // フィルハンドル: 最後の範囲 E1:E3 の右下の四角を下へ
  const fh = await page.locator('.ssg-fill-handle').first().boundingBox().catch(() => null)
  console.log('fill handle box', fh)
  if (fh) {
    const to = await L.cellCenter(page, 'EX-00006', 'account')
    await page.mouse.move(fh.x + fh.width / 2, fh.y + fh.height / 2); await page.mouse.down(); await page.mouse.move(to.x, to.y, { steps: 6 }); await page.mouse.up(); await page.waitForTimeout(300)
    n = await dump(page, n)
    await show(page, 'after fill')
  }
  // 元に戻す 2 回
  await page.keyboard.press('Control+z'); await page.waitForTimeout(150); await show(page, 'undo1')
  await page.keyboard.press('Control+z'); await page.waitForTimeout(150); await show(page, 'undo2')
  n = await dump(page, n)
  console.log(logs.join('\n'))
  await browser.close()
})()
