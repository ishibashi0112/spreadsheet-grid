// IME とキー操作(セル単位)を記録する
const { chromium } = require('playwright')
const { Recorder, clickCell, dblCell, settle } = require('./lib.cjs')
;(async () => {
  const [port, outDir] = process.argv.slice(2)
  const browser = await chromium.launch()
  const context = await browser.newContext({ viewport: { width: 1400, height: 800 }, reducedMotion: 'reduce' })
  const page = await context.newPage()
  const R = new Recorder(page, 'ime', outDir)
  const k = page.keyboard
  const cdp = await context.newCDPSession(page)
  await page.goto(`http://127.0.0.1:${port}/?s=main`)
  await page.waitForSelector('.ssg-body-row')
  await R.cap('load')
  const step = async (label, fn, opts = {}) => {
    try { await fn() } catch (e) { R.console.push({ step: R.steps.length, type: 'script-error', text: `${label}: ${e.message.split('\n')[0]}` }) }
    return R.cap(label, opts)
  }
  await step('IME on active cell (no editor)', async () => {
    await clickCell(page, 1, 'name')
    await cdp.send('Input.imeSetComposition', { text: 'やまだ', selectionStart: 3, selectionEnd: 3 })
    await settle(page)
    await cdp.send('Input.insertText', { text: '山田' })
  })
  await step('Enter after IME', () => k.press('Enter'))
  await step('F2 editor + IME composing then Enter key(229)', async () => {
    await clickCell(page, 2, 'name')
    await k.press('F2')
    await k.press('End')
    await cdp.send('Input.imeSetComposition', { text: 'とうきょう', selectionStart: 5, selectionEnd: 5 })
    await settle(page)
    // 変換中の Enter(keyCode 229)
    await cdp.send('Input.dispatchKeyEvent', { type: 'rawKeyDown', key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 229, nativeVirtualKeyCode: 229 })
    await cdp.send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 229, nativeVirtualKeyCode: 229 })
  })
  await step('commit composition', () => cdp.send('Input.insertText', { text: '東京' }))
  await step('Enter commits', () => k.press('Enter'))
  await step('Tab across row to last col and Tab out', async () => {
    await clickCell(page, 3, 'status')
    await k.press('Tab')
    await k.press('Tab')
  })
  await step('Ctrl+ArrowRight / Ctrl+ArrowDown / Home / End', async () => {
    await clickCell(page, 4, 'name')
    await k.press('Control+ArrowRight')
    await k.press('Control+ArrowDown')
    await k.press('Home')
    await k.press('End')
  }, { wait: 300 })
  await step('Ctrl+ArrowUp', () => k.press('Control+ArrowUp'), { wait: 300 })
  await step('Shift+Arrow range + Delete', async () => {
    await clickCell(page, 2, 'qty')
    await k.press('Shift+ArrowDown')
    await k.press('Shift+ArrowRight')
    await k.press('Delete')
  })
  await step('Ctrl+Shift+Z redo none / undo', async () => {
    await k.press('Control+z')
    await k.press('Control+Shift+z')
  })
  await step('typing number start "-" then 3', async () => {
    await clickCell(page, 5, 'qty')
    await k.type('-3')
    await k.press('Enter')
  })
  await step('select typing start', async () => {
    await clickCell(page, 6, 'status')
    await k.type('入')
  })
  await step('select Enter', () => k.press('Enter'))
  R.save()
  await browser.close()
})()
