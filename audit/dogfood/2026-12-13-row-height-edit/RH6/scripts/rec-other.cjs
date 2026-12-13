// detail / label / autoh / big の操作を記録する: node rec-other.cjs <port> <outDir> <name> <query>
const { chromium } = require('playwright')
const { Recorder, clickCell, dblCell, cellBox, settle } = require('./lib.cjs')

;(async () => {
  const [port, outDir, name, query] = process.argv.slice(2)
  const browser = await chromium.launch()
  const context = await browser.newContext({ viewport: { width: 1400, height: 800 }, deviceScaleFactor: 1, reducedMotion: process.env.MOTION ? 'no-preference' : 'reduce' })
  await context.grantPermissions(['clipboard-read', 'clipboard-write'], { origin: `http://127.0.0.1:${port}` })
  const page = await context.newPage()
  const R = new Recorder(page, name, outDir)
  const k = page.keyboard
  const big = /n=(\d{6,})/.test(query)
  await page.goto(`http://127.0.0.1:${port}/?${query}`)
  await page.waitForSelector('.ssg-body-row', { timeout: 60000 })
  await R.cap('load', { shot: true, wait: 800, html: !big || true })
  const step = async (label, fn, opts = {}) => {
    try {
      await fn()
    } catch (e) {
      R.console.push({ step: R.steps.length, type: 'script-error', text: `${label}: ${e.message.split('\n')[0]}` })
    }
    return R.cap(label, opts)
  }
  const grid = (fn, ...args) => page.evaluate(([fn, args]) => {
    const g = window.__grid
    return g[fn](...args)
  }, [fn, args])
  const midRow = () => page.locator('[data-pane="center"].ssg-body-row[data-row-index]').evaluateAll((els) => {
    const hit = els.find((e) => { const t = e.getBoundingClientRect().top; return t > 300 && t < 520 })
    return hit ? Number(hit.getAttribute('data-row-index')) : null
  })
  const keyOf = (i) => page.evaluate((i) => window.__rows()[i].id, i)

  if (name.startsWith('detail')) {
    const n = Number(/n=(\d+)/.exec(query)?.[1] ?? 2000)
    await step('toggles count', async () => {})
    await step('click toggle row0', async () => {
      const t = page.getByRole('button', { name: /行 1 の詳細を開く/ })
      await t.first().click({ timeout: 3000 })
    }, { shot: true })
    await step('handle open row 2 key', () => grid('setDetailRowExpanded', 3, true))
    await step('click last col row0 + Tab into card', async () => {
      await clickCell(page, 0, 'memo')
      await k.press('Tab')
    })
    await step('type in card', () => k.type('abc'))
    await step('Shift+Tab back', async () => {
      await k.press('Shift+Tab')
    })
    await step('card close button', async () => {
      await page.getByRole('button', { name: '閉じる' }).first().click({ timeout: 3000 })
    })
    await step('ArrowDown x4 past band', async () => {
      await clickCell(page, 1, 'name')
      for (let i = 0; i < 4; i++) await k.press('ArrowDown')
    })
    await step('open 40 rows by handle', async () => {
      await page.evaluate(() => {
        const rows = window.__rows()
        for (let i = 0; i < 80; i += 2) window.__grid.setDetailRowExpanded(rows[i].id, true)
      })
    }, { shot: true })
    await step('wheel 3000', async () => {
      await page.mouse.move(700, 400)
      await page.mouse.wheel(0, 3000)
    }, { wait: 400 })
    await step('Ctrl+End', async () => {
      await clickCell(page, await midRow(), 'name')
      await k.press('Control+End')
    }, { shot: true, wait: 400 })
    await step('open last row by handle', async () => {
      const key = await keyOf(n - 2)
      await grid('setDetailRowExpanded', key, true)
    }, { shot: true, wait: 400 })
    await step('scrollToRow middle', () => grid('scrollToRow', Math.floor(n / 2)), { wait: 400 })
    await step('open middle row', async () => {
      const key = await keyOf(Math.floor(n / 2) + 1)
      await grid('setDetailRowExpanded', key, true)
    }, { shot: true, wait: 400 })
    await step('Ctrl+Home', async () => {
      await clickCell(page, await midRow(), 'name')
      await k.press('Control+Home')
    }, { wait: 400 })
    await step('collapse all', () => grid('collapseAllDetailRows'), { wait: 300 })
  } else if (name.startsWith('label')) {
    await step('ArrowDown across label', async () => {
      await clickCell(page, 10, 'name')
      for (let i = 0; i < 6; i++) await k.press('ArrowDown')
    })
    await step('copy range across label', async () => {
      await clickCell(page, 1, 'name')
      await clickCell(page, 3, 'qty', { modifiers: ['Shift'] })
      await settle(page)
      await k.press('Control+c')
    }, { clipboard: true })
    await step('paste across label', async () => {
      const first = await page.locator('[data-pane="center"].ssg-body-row[data-row-index="22"]').count()
      await clickCell(page, 12, 'name')
      await k.press('Control+v')
      await settle(page, 200)
      await clickCell(page, 24, 'name')
      await k.press('Control+v')
    }, { wait: 300 })
    await step('wheel 2000 (sticky)', async () => {
      await page.mouse.move(700, 400)
      await page.mouse.wheel(0, 2000)
    }, { shot: true, wait: 400 })
    await step('PageDown x2', async () => {
      const idx = await page.locator('[data-pane="center"].ssg-body-row[data-row-index]').evaluateAll((els) => els.map((e) => e.getBoundingClientRect().top > 300 ? e.getAttribute('data-row-index') : null).filter(Boolean)[0])
      await clickCell(page, Number(idx), 'name').catch(() => {})
      await k.press('PageDown')
      await k.press('PageDown')
    }, { wait: 300 })
    await step('Ctrl+End', () => k.press('Control+End'), { shot: true, wait: 400 })
    await step('Ctrl+Home', () => k.press('Control+Home'), { wait: 400 })
    await step('scrollToRow mid', async () => {
      const n = await page.evaluate(() => window.__rows().length)
      await grid('scrollToRow', Math.floor(n / 2))
    }, { shot: true, wait: 400 })
    await step('ArrowUp x5 from mid', async () => {
      const idx = await page.locator('[data-pane="center"].ssg-body-row[data-row-index]').evaluateAll((els) => els.map((e) => e.getBoundingClientRect().top > 300 && e.getBoundingClientRect().top < 500 ? e.getAttribute('data-row-index') : null).filter(Boolean)[0])
      await clickCell(page, Number(idx), 'name').catch(() => {})
      for (let i = 0; i < 5; i++) await k.press('ArrowUp')
    }, { wait: 300 })
    await step('edit in mid', async () => {
      await k.type('X')
      await k.press('Enter')
    }, { wait: 300 })
  } else if (name.startsWith('autoh')) {
    await step('dblclick memo + Alt+Enter multi line', async () => {
      await dblCell(page, 1, 'memo')
      await settle(page)
      await k.press('End')
      await k.press('Alt+Enter')
      await k.type('2 行目を足す')
      await k.press('Alt+Enter')
      await k.type('3 行目')
      await k.press('Enter')
    }, { shot: true, wait: 400 })
    await step('Ctrl+End', async () => {
      await clickCell(page, 1, 'name')
      await k.press('Control+End')
    }, { shot: true, wait: 600 })
    await step('scrollToRow 250', () => grid('scrollToRow', 250), { wait: 600 })
    await step('PageUp x2', async () => {
      await k.press('PageUp')
      await k.press('PageUp')
    }, { wait: 600 })
    await step('Ctrl+Home', () => k.press('Control+Home'), { shot: true, wait: 600 })
    await step('undo', () => k.press('Control+z'), { wait: 400 })
  } else if (name.startsWith('big')) {
    const n = Number(/n=(\d+)/.exec(query)?.[1])
    await step('click + Ctrl+End', async () => {
      await clickCell(page, 1, 'name')
      await k.press('Control+End')
    }, { shot: true, wait: 600 })
    await step('dblclick edit near end', async () => {
      const idx = await page.locator('[data-pane="center"].ssg-body-row[data-row-index]').evaluateAll((els) => els.map((e) => e.getBoundingClientRect().top > 300 && e.getBoundingClientRect().top < 500 ? e.getAttribute('data-row-index') : null).filter(Boolean)[0])
      await dblCell(page, Number(idx), 'name')
      await k.press('Control+a')
      await k.type('末尾付近')
      await k.press('Enter')
    }, { wait: 400 })
    await step('Ctrl+Home', () => k.press('Control+Home'), { wait: 600 })
    await step('scrollToRow mid', () => grid('scrollToRow', Math.floor(n / 2)), { wait: 600 })
    await step('scrollToRow last', () => grid('scrollToRow', n - 1), { wait: 600 })
    await step('scrollToRow 1', () => grid('scrollToRow', 1), { wait: 600 })
    await step('PageDown x5', async () => {
      await clickCell(page, 2, 'name')
      for (let i = 0; i < 5; i++) await k.press('PageDown')
    }, { wait: 600 })
    await step('wheel 50000', async () => {
      await page.mouse.move(700, 400)
      for (let i = 0; i < 10; i++) await page.mouse.wheel(0, 5000)
    }, { wait: 600 })
    await step('drag scrollbar thumb to 70%', async () => {
      const sc = await page.locator('.ssg-scroll-container').boundingBox()
      const x = sc.x + sc.width - 5
      // つまみの位置を探す: 上から少し下を押して引く
      const st = await page.evaluate(() => { const s = document.querySelector('.ssg-scroll-container'); return { top: s.scrollTop, sh: s.scrollHeight, ch: s.clientHeight } })
      const thumbY = sc.y + (st.top / st.sh) * sc.height + 4
      await page.mouse.move(x, thumbY)
      await page.mouse.down()
      await page.mouse.move(x, sc.y + sc.height * 0.7, { steps: 10 })
      await page.mouse.up()
    }, { shot: true, wait: 600 })
    await step('ArrowDown x3 + ArrowUp', async () => {
      const idx = await page.locator('[data-pane="center"].ssg-body-row[data-row-index]').evaluateAll((els) => els.map((e) => e.getBoundingClientRect().top > 300 && e.getBoundingClientRect().top < 500 ? e.getAttribute('data-row-index') : null).filter(Boolean)[0])
      await clickCell(page, Number(idx), 'qty')
      for (let i = 0; i < 3; i++) await k.press('ArrowDown')
      await k.press('ArrowUp')
    }, { wait: 400 })
    await step('copy + paste in big', async () => {
      await k.press('Control+c')
      await k.press('ArrowDown')
      await k.press('Control+v')
    }, { wait: 400, clipboard: true })
    await step('undo', () => k.press('Control+z'), { wait: 400 })
  }
  R.save()
  await browser.close()
})()
