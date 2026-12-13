// main 場面(2,000 行)の操作を記録する: node rec-main.cjs <port> <outDir>
const { chromium } = require('playwright')
const { Recorder, clickCell, dblCell, cellBox, settle } = require('./lib.cjs')

;(async () => {
  const port = process.argv[2]
  const outDir = process.argv[3]
  const browser = await chromium.launch()
  const context = await browser.newContext({ viewport: { width: 1400, height: 800 }, deviceScaleFactor: 1, reducedMotion: process.env.MOTION ? 'no-preference' : 'reduce' })
  await context.grantPermissions(['clipboard-read', 'clipboard-write'], { origin: `http://127.0.0.1:${port}` })
  const page = await context.newPage()
  const R = new Recorder(page, 'main', outDir)
  const k = page.keyboard
  await page.goto(`http://127.0.0.1:${port}/?s=main`)
  await page.waitForSelector('.ssg-body-row')
  await R.cap('load', { shot: true, wait: 500 })

  const step = async (label, fn, opts) => {
    try {
      await fn()
    } catch (e) {
      R.console.push({ step: R.steps.length, type: 'script-error', text: `${label}: ${e.message.split('\n')[0]}` })
    }
    return R.cap(label, opts)
  }

  await step('click 品名 row1', () => clickCell(page, 1, 'name'))
  await step('type Bolt (打ち始め)', () => k.type('Bolt-9'))
  await step('Enter 確定', () => k.press('Enter'))
  await step('F2 on 数量 row2 + type 12 + Tab', async () => {
    await clickCell(page, 2, 'qty')
    await k.press('F2')
    await k.press('Control+A')
    await k.type('12')
    await k.press('Tab')
  })
  await step('単価 type 99 then Esc', async () => {
    await k.type('99')
    await k.press('Escape')
  })
  await step('単価 reject 2000 Enter', async () => {
    await k.type('2000')
    await k.press('Enter')
  }, { shot: true })
  await step('Esc after reject', () => k.press('Escape'))
  await step('数量 mark -5', async () => {
    await clickCell(page, 4, 'qty')
    await k.type('-5')
    await k.press('Enter')
  }, { shot: true })
  await step('select 分類 Enter, Down, Enter', async () => {
    await clickCell(page, 5, 'category')
    await k.press('Enter')
    await settle(page)
    await k.press('ArrowDown')
    await k.press('Enter')
  })
  await step('select open by dblclick (shot)', async () => {
    await dblCell(page, 6, 'category')
  }, { shot: true })
  await step('select Esc', () => k.press('Escape'))
  await step('date F2 + type', async () => {
    await clickCell(page, 3, 'arrivedAt')
    await k.press('F2')
    await settle(page)
    await k.type('03152026')
    await k.press('Enter')
  })
  await step('checkbox click', () => clickCell(page, 1, 'done'))
  await step('checkbox Space', async () => {
    await clickCell(page, 2, 'done')
    await k.press('Space')
  })
  await step('custom memo dblclick + type + Enter', async () => {
    await dblCell(page, 7, 'memo')
    await settle(page)
    await k.press('End')
    await k.type(' 追記')
    await k.press('Enter')
  })
  await step('custom memo typing start + Esc', async () => {
    await clickCell(page, 8, 'memo')
    await k.type('abc')
    await k.press('Escape')
  })
  await step('undo x2', async () => {
    await k.press('Control+z')
    await settle(page)
    await k.press('Control+z')
  })
  await step('redo x1', () => k.press('Control+y'))
  await step('range select + copy', async () => {
    await clickCell(page, 9, 'name')
    await clickCell(page, 11, 'qty', { modifiers: ['Shift'] })
    await k.press('Control+c')
  }, { clipboard: true, shot: true })
  await step('paste at row 13', async () => {
    await clickCell(page, 13, 'name')
    await k.press('Control+v')
  }, { wait: 300 })
  await step('paste 1 cell to range (fill)', async () => {
    await clickCell(page, 0, 'status')
    await k.press('Control+c')
    await clickCell(page, 10, 'status')
    await clickCell(page, 12, 'status', { modifiers: ['Shift'] })
    await k.press('Control+v')
  }, { wait: 300 })
  await step('cut + paste', async () => {
    await clickCell(page, 1, 'name')
    await k.press('Control+x')
    await settle(page)
    await clickCell(page, 11, 'memo')
    await k.press('Control+v')
  }, { wait: 300, clipboard: true })
  await step('Delete range', async () => {
    await clickCell(page, 9, 'qty')
    await clickCell(page, 10, 'price', { modifiers: ['Shift'] })
    await k.press('Delete')
  })
  await step('fill handle drag', async () => {
    await clickCell(page, 3, 'qty')
    await clickCell(page, 4, 'qty', { modifiers: ['Shift'] })
    await settle(page)
    const h = await page.locator('.ssg-fill-handle').first().boundingBox()
    const target = await cellBox(page, 8, 'qty')
    await page.mouse.move(h.x + h.width / 2, h.y + h.height / 2)
    await page.mouse.down()
    await page.mouse.move(target.x + target.width / 2, target.y + target.height / 2, { steps: 8 })
    await page.mouse.up()
  }, { shot: true })
  await step('Ctrl+D (excel)', async () => {
    await clickCell(page, 10, 'name')
    await clickCell(page, 12, 'name', { modifiers: ['Shift'] })
    await k.press('Control+d')
  })
  await step('context menu open', async () => {
    const b = await cellBox(page, 10, 'name')
    await page.mouse.click(b.x + 20, b.y + 10, { button: 'right' })
  }, { shot: true })
  await step('context menu 下に行を挿入', async () => {
    await page.getByRole('menuitem', { name: /^下に.*挿入/ }).click()
  })
  await step('context menu 行を削除', async () => {
    const b = await cellBox(page, 11, 'name')
    await page.mouse.click(b.x + 20, b.y + 10, { button: 'right' })
    await settle(page)
    await page.getByRole('menuitem', { name: /行を削除/ }).click()
  })
  await step('context menu 内容を消す', async () => {
    const b = await cellBox(page, 12, 'category')
    await page.mouse.click(b.x + 20, b.y + 10, { button: 'right' })
    await settle(page)
    await page.getByRole('menuitem', { name: '内容を消す' }).click()
  })
  await step('find Ctrl+F 座金', async () => {
    await clickCell(page, 0, 'name')
    await k.press('Control+f')
    await settle(page)
    await k.type('座金')
    await settle(page, 400)
    await k.press('Enter')
    await settle(page)
    await k.press('Enter')
  }, { shot: true, wait: 300 })
  await step('find Esc', () => k.press('Escape'))
  await step('replace Ctrl+H all', async () => {
    await clickCell(page, 0, 'name')
    await k.press('Control+h')
    await settle(page)
    await k.type('ナット')
    await settle(page, 400)
    const repl = page.getByRole('textbox', { name: /置換/ }).first()
    await repl.click()
    await k.type('ナットM6')
    await page.getByRole('button', { name: /すべて置換/ }).click()
  }, { wait: 800, shot: true })
  await step('replace close', () => k.press('Escape'))
  await step('newRow focus + type', async () => {
    await page.evaluate(() => window.__grid.focusNewRow())
    await settle(page)
    await k.type('Gear-1')
    await k.press('Tab')
  }, { shot: true, wait: 300 })
  await step('newRow type qty + Enter commit', async () => {
    await k.press('Tab')
    await k.type('7')
    await k.press('Enter')
  }, { wait: 300, shot: true })
  await step('newRow undo', () => k.press('Control+z'), { wait: 300 })
  await step('Ctrl+Home', async () => {
    await k.press('Escape')
    await k.press('Control+Home')
  })
  await step('Ctrl+End', () => k.press('Control+End'), { shot: true })
  await step('Ctrl+Home again', () => k.press('Control+Home'))
  await step('PageDown x3', async () => {
    await k.press('PageDown')
    await k.press('PageDown')
    await k.press('PageDown')
  })
  await step('scrollToRow 1000', () => page.evaluate(() => window.__grid.scrollToRow(1000)), { wait: 300 })
  await step('wheel 2000', async () => {
    const b = await cellBox(page, 1005, 'name').catch(() => null)
    await page.mouse.move(700, 400)
    await page.mouse.wheel(0, 2000)
  }, { wait: 300 })
  await step('sort via Alt+Down menu', async () => {
    await page.evaluate(() => window.__grid.scrollToRow(0))
    await settle(page)
    await clickCell(page, 0, 'qty')
    await k.press('Alt+ArrowDown')
    await settle(page, 300)
    await page.getByRole('menuitemradio', { name: /昇順/ }).first().click()
  }, { wait: 300, shot: true })
  await step('global filter', async () => {
    await page.getByPlaceholder('グローバルフィルター').click()
    await k.type('ばね')
  }, { wait: 800 })
  await step('clear filter', async () => {
    await page.getByPlaceholder('グローバルフィルター').fill('')
  }, { wait: 800 })
  await step('outside click while editing', async () => {
    await page.evaluate(() => window.__grid.scrollToRow(0))
    await settle(page)
    await dblCell(page, 2, 'name')
    await k.type('外')
    await page.getByLabel('外の入力欄').click()
  }, { wait: 300 })
  await step('dark', async () => {
    await page.getByRole('button', { name: 'ダーク切替' }).click()
    await clickCell(page, 2, 'qty')
  }, { shot: true })
  R.save()
  await browser.close()
})()
