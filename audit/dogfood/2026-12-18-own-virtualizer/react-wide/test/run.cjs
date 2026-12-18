// 同じ操作を流して、各手の後のグリッドの状態を JSON に書く。
// 使い方: node run.cjs <出力名> <URL> [dsf] [scenario]
//   dsf: 1 / 1.5 / 2(deviceScaleFactor)。scenario: all(既定)/ scroll / ops / filter / dialog
const { chromium } = require('playwright')
const fs = require('fs')
const path = require('path')

const [label, url, dsfArg = '1', scenario = 'all'] = process.argv.slice(2)
const dsf = Number(dsfArg)
const OUT = path.join(__dirname, 'results')
fs.mkdirSync(OUT, { recursive: true })

const MAIN = '[data-testid=grid-panel] .ssg-root'
const DLG = '[data-testid=dialog] .ssg-root'

;(async () => {
  const browser = await chromium.launch()
  const context = await browser.newContext({ viewport: { width: 1400, height: 900 }, deviceScaleFactor: dsf })
  await context.addInitScript({ path: path.join(__dirname, 'page-helpers.js') })
  // ResizeObserver のループなど、例外でないエラーもひろう
  await context.addInitScript(() => {
    window.addEventListener('error', (e) => {
      if (!e.error) console.error('[window error] ' + e.message)
    })
  })
  const page = await context.newPage()
  let errors = []
  page.on('pageerror', (e) => errors.push('pageerror: ' + e.message))
  page.on('console', (m) => {
    if (m.type() === 'error' || m.type() === 'warning') errors.push(`${m.type()}: ${m.text()}`)
  })
  await page.goto(url)
  await page.waitForSelector(MAIN + ' .ssg-scroll-container')

  const steps = []
  let gapShots = 0
  async function snap(name, opts = {}) {
    const root = opts.root ?? MAIN
    const st = await page.evaluate(([r, o]) => window.__h.settle(r, o), [root, opts.settle ?? {}])
    const data = await page.evaluate((r) => window.__h.collect(r), root)
    if (opts.filter) data.filterList = await page.evaluate(() => window.__h.collectFilterList())
    if (opts.transient) data.transient = await page.evaluate(() => window.__transient ?? null)
    const rec = { name, root: root === MAIN ? 'main' : 'dialog', settle: st, ...data, errors }
    errors = []
    steps.push(rec)
    const gaps = (data.headerGaps?.length ?? 0) + (data.rowGapCount ?? 0) + (data.filterList?.gaps?.length ?? 0)
    if (gaps && gapShots < 15) {
      gapShots++
      await page.screenshot({ path: path.join(OUT, `${label}-gap-${steps.length}.png`) })
    }
    process.stdout.write('.')
    return rec
  }

  const ev = (fn, arg) => page.evaluate(fn, arg)
  const scrollLeftOf = (root = MAIN) => ev((r) => document.querySelector(r).querySelector('.ssg-scroll-container').scrollLeft, root)
  async function gridCenterPoint(root = MAIN) {
    return ev((r) => {
      const sc = document.querySelector(r).querySelector('.ssg-scroll-container')
      const b = sc.getBoundingClientRect()
      return { x: b.left + b.width * 0.6, y: b.top + b.height * 0.6 }
    }, root)
  }
  async function wheel(dx, dy = 0, root = MAIN, name) {
    const prev = await scrollLeftOf(root)
    const pt = await gridCenterPoint(root)
    await page.mouse.move(pt.x, pt.y)
    await ev((r) => window.__h.armTransient(r), root)
    await page.mouse.wheel(dx, dy)
    return snap(name ?? `wheel ${dx},${dy}`, { root, transient: true, settle: { prevLeft: prev, waitChange: dx ? 60 : 0 } })
  }
  async function setLeft(x, root = MAIN, name) {
    const prev = await scrollLeftOf(root)
    await ev(([r, v]) => {
      window.__h.armTransient(r)
      const sc = document.querySelector(r).querySelector('.ssg-scroll-container')
      sc.scrollLeft = v === 'max' ? sc.scrollWidth : v
    }, [root, x])
    return snap(name ?? `scrollLeft=${x}`, { root, transient: true, settle: { prevLeft: prev, waitChange: 10 } })
  }
  async function clickCell(key, nth = 2, root = MAIN) {
    // 見えている nth 番目の行のそのキーのセルを押す
    const pt = await ev(([r, k, n]) => {
      const rt = document.querySelector(r)
      const sc = rt.querySelector('.ssg-scroll-container')
      const scb = sc.getBoundingClientRect()
      const hb = rt.querySelector('.ssg-header-row[data-pane=center]').getBoundingClientRect().bottom
      if (k === '*first-visible-center*') {
        const c = [...rt.querySelectorAll('.ssg-header-row[data-pane=center] [data-ssg-col-key]')].find((c) => c.getBoundingClientRect().left > scb.left + 200)
        k = c.getAttribute('data-ssg-col-key')
      }
      const cells = [...rt.querySelectorAll(`.ssg-body-row [data-ssg-col-key="${k}"]`)]
        .map((c) => c.getBoundingClientRect())
        .filter((b) => b.top > hb + 2 && b.bottom < scb.top + sc.clientHeight - 5 && b.left >= scb.left && b.right <= scb.left + sc.clientWidth)
        .sort((a, b) => a.top - b.top)
      const b = cells[n] ?? cells[0]
      return b ? { x: b.left + Math.min(20, b.width / 2), y: b.top + b.height / 2 } : null
    }, [root, key, nth])
    if (!pt) throw new Error('cell not visible: ' + key)
    await page.mouse.click(pt.x, pt.y)
  }
  async function press(key, n = 1) {
    for (let i = 0; i < n; i++) await page.keyboard.press(key)
  }
  async function headerBox(key, root = MAIN) {
    return ev(([r, k]) => {
      const c = document.querySelector(r).querySelector(`[role=columnheader][data-ssg-col-key="${k}"]`)
      if (!c) return null
      const b = c.getBoundingClientRect()
      return { x: b.left, y: b.top, w: b.width, h: b.height }
    }, [root, key])
  }
  async function revealColumn(key) {
    await ev((k) => {
      const g = window.__grid
      const ci = g.getColIndex(k)
      const ac = g.getActiveCell()
      g.scrollToCell(ac ? ac.row : 0, ci, { align: 'center' })
    }, key)
    await page.evaluate((r) => window.__h.settle(r, {}), MAIN)
  }
  // 見出しを中央ペインの左寄りへ出す(見出しの style.left = 中央の中の位置)
  async function bringHeaderToStart(key, pad = 20) {
    const left = await ev((k) => {
      const c = document.querySelector('[data-testid=grid-panel] .ssg-root .ssg-header-row[data-pane=center] [data-ssg-col-key="' + k + '"]')
      return c ? parseFloat(c.style.left) : null
    }, key)
    if (left === null) {
      await revealColumn(key)
      return bringHeaderToStart(key, pad)
    }
    await setLeft(Math.max(0, left - pad))
  }
  // ドラッグを始める点が見出しの中(リサイズの帯か掴み手)に当たっているか
  async function hitCheck(pt, key, what) {
    const ok = await ev(([x, y, k, w]) => {
      const el = document.elementFromPoint(x, y)
      if (!el) return 'none'
      const h = el.closest('[role=columnheader]')
      if (!h || h.getAttribute('data-ssg-col-key') !== k) return 'miss:' + (h ? h.getAttribute('data-ssg-col-key') : el.className)
      if (w === 'resize' && !el.closest('.ssg-header-resize')) return 'miss-resize:' + el.className
      if (w === 'grip' && !el.closest('.ssg-header-grip')) return 'miss-grip:' + el.className
      return 'ok'
    }, [pt.x, pt.y, key, what])
    if (ok !== 'ok') throw new Error(`drag start not on ${what} of ${key}: ${ok}`)
  }
  async function openColumnMenu(key) {
    await revealColumn(key)
    const hb = await headerBox(key)
    await page.mouse.click(hb.x + hb.w / 2, hb.y + hb.h - 10, { button: 'right' })
    await page.waitForSelector('.ssg-menu-item')
  }
  async function menuClick(text) {
    await page.locator('.ssg-menu-item', { hasText: text }).first().click()
  }
  async function dragMouse(from, to, steps = 12) {
    await page.mouse.move(from.x, from.y)
    await page.mouse.down()
    for (let i = 1; i <= steps; i++) {
      await page.mouse.move(from.x + ((to.x - from.x) * i) / steps, from.y + ((to.y - from.y) * i) / steps)
      await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => r())))
    }
    await page.mouse.up()
  }
  async function click(testid) {
    await page.locator(`[data-testid=${testid}]`).click()
  }

  const run = (s) => scenario === 'all' || scenario === s

  await snap('initial')

  if (run('scroll')) {
    // ホイールで少しずつ
    for (let i = 0; i < 8; i++) await wheel(110)
    // 大きく
    await wheel(3000)
    await wheel(-1700)
    await wheel(25000)
    await wheel(-260)
    await wheel(-40000)
    // 斜め(縦と横)
    await wheel(700, 900)
    await wheel(-300, -400)
    // スクロールバーの位置を直接
    for (const x of [5000, 12345, 8000.5, 'max', 17000, 333, 0]) await setLeft(x)
    // 連続で書く(描き終わる前に次)
    await ev(() => {
      const sc = document.querySelector('[data-testid=grid-panel] .ssg-root .ssg-scroll-container')
      sc.scrollLeft = 3000
      sc.scrollLeft = 9000
      requestAnimationFrame(() => {
        sc.scrollLeft = 4200
      })
    })
    await snap('rapid writes 3000/9000/4200', { settle: { prevLeft: 0, waitChange: 10 } })
    await setLeft(0)
  }

  if (run('ops')) {
    // キーボード
    await clickCell('category', 2)
    await snap('click category')
    await press('End')
    await snap('End')
    await press('Home')
    await snap('Home')
    await press('Control+ArrowRight')
    await snap('Ctrl+Right')
    await press('Control+ArrowLeft')
    await snap('Ctrl+Left')
    await press('ArrowRight', 12)
    await snap('Right x12')
    await press('Control+ArrowRight')
    await press('ArrowLeft', 7)
    await snap('Ctrl+Right then Left x7')
    await press('Home')
    await snap('Home again')
    await clickCell('category', 3)
    for (const n of [20, 20, 20, 20, 20, 16]) {
      await press('Tab', n)
      await snap(`Tab x${n}`)
    }
    await press('Shift+Tab', 5)
    await snap('Shift+Tab x5')
    await press('Home')
    await snap('Home after tabs')

    // 列の幅を広げて縮める
    await bringHeaderToStart('c006')
    for (const [dx, nm] of [[220, 'widen c006 +220'], [-170, 'shrink c006 -170']]) {
      const hb = await headerBox('c006')
      const from = { x: hb.x + hb.w - 2, y: hb.y + hb.h / 2 }
      await hitCheck(from, 'c006', 'resize')
      await dragMouse(from, { x: from.x + dx, y: from.y })
      await snap(nm)
    }
    // 右へスクロールした所で幅を変える
    await setLeft(6000)
    {
      const key = await ev(() => {
        const hc = document.querySelector('[data-testid=grid-panel] .ssg-root .ssg-header-row[data-pane=center]')
        const sc = document.querySelector('[data-testid=grid-panel] .ssg-root .ssg-scroll-container').getBoundingClientRect()
        const cells = [...hc.querySelectorAll('[data-ssg-col-key]')].filter((c) => {
          const b = c.getBoundingClientRect()
          return b.left > sc.left + 400 && b.right < sc.left + 900
        })
        return cells[0]?.getAttribute('data-ssg-col-key')
      })
      const hb = await headerBox(key)
      const from = { x: hb.x + hb.w - 2, y: hb.y + hb.h / 2 }
      await hitCheck(from, key, 'resize')
      await dragMouse(from, { x: from.x + 400, y: from.y })
      await snap(`widen ${key} +400 at 6000`)
      let hb2 = await headerBox(key)
      let from2 = { x: hb2.x + hb2.w - 2, y: hb2.y + hb2.h / 2 }
      const vis = await ev(() => document.querySelector('[data-testid=grid-panel] .ssg-root .ssg-inner-row > .ssg-center-pane').nextElementSibling.getBoundingClientRect().left)
      if (from2.x > vis - 4) {
        await bringHeaderToStart(key)
        await snap(`bring ${key} to start`)
        hb2 = await headerBox(key)
        from2 = { x: hb2.x + hb2.w - 2, y: hb2.y + hb2.h / 2 }
      }
      await hitCheck(from2, key, 'resize')
      await dragMouse(from2, { x: from2.x - 350, y: from2.y })
      await snap(`shrink ${key} -350 at 6000`)
    }
    // 右端で幅を縮める(スクロール幅が減って位置が詰まる)
    await setLeft('max')
    {
      const hb = await headerBox('c116')
      if (hb) {
        const from = { x: hb.x + hb.w - 2, y: hb.y + hb.h / 2 }
        await hitCheck(from, 'c116', 'resize')
        await dragMouse(from, { x: from.x - 150, y: from.y })
        await snap('shrink c116 at max')
      }
    }

    // 列を隠して出す(ボタン)
    await revealColumn('c030')
    await snap('reveal c030')
    await click('toggle-range')
    await snap('hide c020-c040')
    await setLeft('max')
    await click('toggle-range')
    await snap('show c020-c040 at max')
    await setLeft(2600)
    await click('toggle-range')
    await snap('hide c020-c040 at 2600')
    await click('toggle-range')
    await snap('show c020-c040 at 2600')

    // ツールパネルで列を隠す / 出す
    await openColumnMenu('category')
    await menuClick('列の表示')
    await page.waitForSelector('.ssg-toolpanel .ssg-chooser-row')
    for (const t of ['メモ9', '数量8', '拠点7']) {
      await page.locator('.ssg-chooser-row .ssg-chooser-toggle', { hasText: new RegExp(`^${t}$`) }).click()
    }
    await snap('toolpanel hide メモ9/数量8/拠点7')
    await page.locator('.ssg-toolpanel .ssg-popover-close').click()
    await setLeft(0)
    await snap('after toolpanel close, left 0')
    await openColumnMenu('category')
    await menuClick('列の表示')
    await page.waitForSelector('.ssg-toolpanel .ssg-chooser-row')
    for (const t of ['メモ9', '数量8', '拠点7']) {
      await page.locator('.ssg-chooser-row .ssg-chooser-toggle', { hasText: new RegExp(`^${t}$`) }).click()
    }
    await page.locator('.ssg-toolpanel .ssg-popover-close').click()
    await snap('toolpanel show again')

    // 列の並べ替え(見出しの掴み手をドラッグ)
    async function gripDrag(from, toX) {
      const a = await headerBox(from)
      await page.mouse.move(a.x + a.w / 2, a.y + a.h - 10)
      const grip = await ev((k) => {
        const g = document.querySelector(`[data-testid=grid-panel] [role=columnheader][data-ssg-col-key="${k}"] .ssg-header-grip`)
        const r = g.getBoundingClientRect()
        return { x: r.left + r.width / 2, y: r.top + r.height / 2 }
      }, from)
      await hitCheck(grip, from, 'grip')
      await dragMouse(grip, { x: toX, y: grip.y }, 16)
    }
    await bringHeaderToStart('c006')
    {
      const b = await headerBox('c009')
      await gripDrag('c006', b.x + b.w * 0.75)
      await snap('drag c006 after c009')
      await page.waitForTimeout(800)
      await snap('drag c006 after c009 +800ms')
    }
    // 右の固定ペインの上で離す(右に固定される)
    {
      const rp = await ev(() => {
        const r = document.querySelector('[data-testid=grid-panel] .ssg-root .ssg-inner-row > .ssg-center-pane').nextElementSibling.getBoundingClientRect()
        return { x: r.left + 12 }
      })
      await gripDrag('c007', rp.x)
      await snap('drag c007 onto right pane')
      await page.waitForTimeout(800)
      await snap('drag c007 onto right pane +800ms')
    }
    await bringHeaderToStart('c024')
    {
      // 右へスクロールした所で、見えている列を左へ大きく(端の自動スクロールはさせない)
      const keys = await ev(() => {
        const hc = document.querySelector('[data-testid=grid-panel] .ssg-root .ssg-header-row[data-pane=center]')
        const cp = document.querySelector('[data-testid=grid-panel] .ssg-root .ssg-inner-row > .ssg-center-pane')
        const lp = cp.previousElementSibling.getBoundingClientRect()
        const rp = cp.nextElementSibling.getBoundingClientRect()
        return [...hc.querySelectorAll('[data-ssg-col-key]')]
          .filter((c) => {
            const b = c.getBoundingClientRect()
            return b.left > lp.right + 10 && b.right < rp.left - 10
          })
          .map((c) => c.getAttribute('data-ssg-col-key'))
      })
      // 列のグループの中の列はグループの外へ動かせない(仕様)ので、グループに入らない列どうしで動かす
      const grouped = (k) => { const n = Number(k.slice(1)); return /^c\d+$/.test(k) && ((n >= 12 && n <= 23) || (n >= 30 && n <= 41) || (n >= 100 && n <= 110)) }
      const free = keys.filter((k) => !grouped(k))
      const from = free[free.length - 1]
      const to = free[0]
      const b = await headerBox(to)
      const a = await headerBox(from)
      await page.mouse.move(a.x + a.w / 2, a.y + a.h - 10)
      const grip = await ev((k) => {
        const g = document.querySelector(`[data-testid=grid-panel] [role=columnheader][data-ssg-col-key="${k}"] .ssg-header-grip`)
        const r = g.getBoundingClientRect()
        return { x: r.left + r.width / 2, y: r.top + r.height / 2 }
      }, from)
      await hitCheck(grip, from, 'grip')
      await dragMouse(grip, { x: b.x + 10, y: grip.y }, 16)
      await snap(`drag ${from} before ${to} at c024`)
      await page.waitForTimeout(800)
      await snap(`drag ${from} before ${to} at c024 +800ms`)
    }
    await click('move-col')
    await snap('move c005 to end')
    await setLeft('max')
    await click('move-col')
    await snap('move c005 back at max')

    // 自動調整
    await openColumnMenu('category')
    await menuClick('すべての列の幅を自動調整')
    await snap('autosize all')
    await setLeft(7000)
    await openColumnMenu(await ev(() => {
      const hc = document.querySelector('[data-testid=grid-panel] .ssg-root .ssg-header-row[data-pane=center]')
      const sc = document.querySelector('[data-testid=grid-panel] .ssg-root .ssg-scroll-container').getBoundingClientRect()
      const c = [...hc.querySelectorAll('[data-ssg-col-key]')].find((c) => c.getBoundingClientRect().left > sc.left + 500)
      return c.getAttribute('data-ssg-col-key')
    }))
    await menuClick('この列の幅を自動調整')
    await snap('autosize one at 7000')

    // 行のグループ化の切り替え
    await setLeft(3000)
    await click('toggle-group')
    await snap('group on at 3000')
    await wheel(2500)
    await setLeft('max')
    await click('toggle-group')
    await snap('group off at max')
    await setLeft(1500)
    await openColumnMenu('dept')
    await menuClick('この列でグループ化')
    await snap('group via menu')
    await wheel(4000)
    await click('toggle-group')
    await snap('group off via button')

    // 列のグループを閉じて開く
    await revealColumn('c015')
    await snap('reveal c015')
    await page.locator('[data-testid=grid-panel] .ssg-col-group-cell[data-ssg-col-group="g-q1"] button[aria-expanded]').click()
    await snap('close g-q1')
    await wheel(600)
    await page.locator('[data-testid=grid-panel] .ssg-col-group-cell[data-ssg-col-group="g-q1"] button[aria-expanded]').click()
    await snap('open g-q1')
    await revealColumn('c038')
    await page.locator('[data-testid=grid-panel] .ssg-col-group-cell[data-ssg-col-group="g-q4"] button[aria-expanded]').click()
    await snap('close g-q4')
    await page.locator('[data-testid=grid-panel] .ssg-col-group-cell[data-ssg-col-group="g-q4"] button[aria-expanded]').click()
    await snap('open g-q4')

    // いくつかの列を広げる(props の幅の変化)
    await setLeft(9000)
    await click('widen')
    await snap('widen some at 9000')

    // タブで隠して出す
    await setLeft(5000)
    await click('tab-other')
    await snap('tab other (hidden)')
    await click('tab-grid')
    await snap('tab grid shown')
    await click('tab-other')
    await page.waitForSelector('[data-testid=other-panel]')
    await click('tab-grid')
    {
      // 出した直後(待たずに)ホイール
      const pt = await gridCenterPoint()
      await page.mouse.move(pt.x, pt.y)
      await page.mouse.wheel(1800, 0)
      await snap('shown then wheel 1800 immediately', { settle: { prevLeft: 5000, waitChange: 60 } })
    }
    await click('tab-other')
    await page.waitForSelector('[data-testid=other-panel]')
    await click('tab-grid')
    await ev(() => {
      const sc = document.querySelector('[data-testid=grid-panel] .ssg-root .ssg-scroll-container')
      sc.scrollLeft = 11000
    })
    await snap('shown then scrollLeft=11000 immediately', { settle: { prevLeft: 6800, waitChange: 10 } })
    // 隠している間にウィンドウの大きさを変えてから出す
    await click('tab-other')
    await page.setViewportSize({ width: 1000, height: 760 })
    await click('tab-grid')
    await snap('resized while hidden then shown')
    await wheel(-900)
    await page.setViewportSize({ width: 1400, height: 900 })
    await snap('viewport back 1400')

    // サイドバーの開閉(表の幅が変わる)
    await setLeft('max')
    await click('toggle-sidebar')
    await snap('sidebar closed at max')
    await click('toggle-sidebar')
    await snap('sidebar open at max')
    await setLeft(4321)
    await click('toggle-sidebar')
    await snap('sidebar closed at 4321')
    await wheel(500)
    await click('toggle-sidebar')
    await snap('sidebar open again')

    // ウィンドウの大きさ
    for (const [w, h] of [[800, 700], [560, 640], [1920, 1000], [1400, 900]]) {
      await page.setViewportSize({ width: w, height: h })
      await snap(`viewport ${w}x${h}`)
      await wheel(700)
    }
    await setLeft('max')
    await page.setViewportSize({ width: 1920, height: 1000 })
    await snap('viewport 1920 at max')
    await page.setViewportSize({ width: 900, height: 800 })
    await snap('viewport 900 after max')
    await page.setViewportSize({ width: 1400, height: 900 })
    await snap('viewport back')
  }

  if (run('dialog')) {
    await click('open-dialog')
    await page.waitForSelector('[data-testid=dialog][open]')
    await snap('dialog open', { root: DLG })
    for (const dx of [150, 150, 900, 5000, -300]) await wheel(dx, 0, DLG, `dialog wheel ${dx}`)
    await setLeft('max', DLG, 'dialog max')
    await setLeft(1234, DLG, 'dialog 1234')
    await clickCell('*first-visible-center*', 1, DLG)
    await press('End')
    await snap('dialog End', { root: DLG })
    await press('Home')
    await snap('dialog Home', { root: DLG })
    await press('Tab', 15)
    await snap('dialog Tab x15', { root: DLG })
    await click('close-dialog')
    await click('open-dialog')
    await page.waitForSelector('[data-testid=dialog][open]')
    await snap('dialog reopened', { root: DLG })
    await wheel(700, 0, DLG, 'dialog reopened wheel 700')
    await click('close-dialog')
    await snap('after dialog closed')
  }

  if (run('filter')) {
    await setLeft(0)
    await openColumnMenu('category')
    await menuClick('フィルター…')
    await page.waitForSelector('.ssg-filter-popover .ssg-filter-option')
    const fsnap = (name) => snap(name, { filter: true, settle: { extra: 'filter' } })
    await fsnap('filter open')
    const listPt = await ev(() => {
      const b = document.querySelector('.ssg-filter-list').getBoundingClientRect()
      return { x: b.left + b.width / 2, y: b.top + b.height / 2 }
    })
    for (const dy of [100, 100, 240, 1000, 5000]) {
      await page.mouse.move(listPt.x, listPt.y)
      await page.mouse.wheel(0, dy)
      await page.evaluate(() => new Promise((r) => setTimeout(r, 0)))
      await fsnap(`filter list wheel ${dy}`)
    }
    for (const y of [30000, 71000, 'max', 12345]) {
      await ev((v) => {
        const l = document.querySelector('.ssg-filter-list')
        l.scrollTop = v === 'max' ? l.scrollHeight : v
      }, y)
      await fsnap(`filter list scrollTop=${y}`)
    }
    // 少しずつ下まで
    await ev(() => {
      document.querySelector('.ssg-filter-list').scrollTop = 0
    })
    await fsnap('filter list top')
    for (let i = 0; i < 6; i++) {
      await page.mouse.move(listPt.x, listPt.y)
      await page.mouse.wheel(0, 13000)
      await fsnap(`filter list wheel 13000 #${i}`)
    }
    // 一番下の値を外す
    await page.locator('.ssg-filter-option').last().click()
    await fsnap('filter uncheck last visible')
    // 検索
    await page.locator('.ssg-filter-input').fill('ギア-29')
    await fsnap('filter search ギア-29')
    await page.locator('.ssg-filter-input').fill('ナット')
    await fsnap('filter search ナット')
    await page.mouse.move(listPt.x, listPt.y)
    await page.mouse.wheel(0, 4000)
    await fsnap('filter search ナット wheel 4000')
    await ev(() => {
      const l = document.querySelector('.ssg-filter-list')
      l.scrollTop = l.scrollHeight
    })
    await fsnap('filter search ナット bottom')
    await page.locator('.ssg-filter-input').fill('')
    await fsnap('filter search cleared')
    await page.locator('.ssg-filter-selectall input').click()
    await page.locator('.ssg-filter-input').fill('ベアリング-00')
    await fsnap('filter search ベアリング-00 after select none')
    const n = await page.locator('.ssg-filter-option').count()
    for (let i = 0; i < Math.min(3, n); i++) await page.locator('.ssg-filter-option').nth(i).click()
    await page.locator('.ssg-filter-input').press('Enter')
    await fsnap('filter pick 3')
    if (await page.locator('.ssg-filter-popover').count()) await page.locator('.ssg-filter-btn-primary').click()
    await snap('after filter close')
    await wheel(3000)
    await setLeft('max')
    // 外す
    await openColumnMenu('category')
    await menuClick('フィルター…')
    await page.waitForSelector('.ssg-filter-popover')
    await page.locator('.ssg-filter-btn-secondary').click()
    if (await page.locator('.ssg-filter-popover').count()) await page.locator('.ssg-filter-btn-primary').click()
    await snap('filter cleared')
  }


  if (scenario === 'extra') {
    const colLeft = (k) => ev((k) => {
      const c = document.querySelector('[data-testid=grid-panel] .ssg-root .ssg-header-row[data-pane=center] [data-ssg-col-key="' + k + '"]')
      return c ? parseFloat(c.style.left) : null
    }, k)
    // 1 列だけ画面より広い列
    await setLeft(8000)
    await click('wide-col')
    await snap('wide c060 on at 8000')
    await bringHeaderToStart('c060')
    const L60 = await colLeft('c060')
    for (const d of [500, 1500, 2600, 2950]) await setLeft(L60 + d, MAIN, `inside c060 +${d}`)
    await wheel(40)
    await wheel(-80)
    await wheel(600)
    await wheel(-3500)
    await bringHeaderToStart('c059', 200)
    await clickCell('c059', 3)
    await snap('click c059')
    await press('Tab')
    await snap('Tab to c060')
    await press('Tab')
    await snap('Tab to c061')
    await press('Shift+Tab')
    await snap('Shift+Tab back to c060')
    await press('Shift+Tab')
    await snap('Shift+Tab back to c059')
    await setLeft(L60 + 1200)
    await click('wide-col')
    await snap('wide c060 off inside it')
    await press('Escape')

    // 中央を 3 列だけに(横スクロールが無くなる)
    await setLeft(4000)
    await click('few-cols')
    await snap('few cols on at 4000')
    await wheel(300)
    await page.setViewportSize({ width: 700, height: 800 })
    await snap('few cols viewport 700')
    await wheel(300)
    await page.setViewportSize({ width: 1400, height: 900 })
    await snap('few cols viewport back')
    await click('few-cols')
    await snap('few cols off')
    await setLeft('max')
    await wheel(-1200)

    // 左に多くの列を固定(左の固定ペインが広い)
    await setLeft(5000)
    await click('pin-many')
    await snap('pin many on at 5000')
    await wheel(800)
    await setLeft('max')
    await page.setViewportSize({ width: 900, height: 800 })
    await snap('pin many viewport 900')
    await wheel(-300)
    await setLeft(2000)
    await page.setViewportSize({ width: 1400, height: 900 })
    await snap('pin many viewport back')
    await click('pin-many')
    await snap('pin many off')
    await wheel(500)

    // すべての列を細く(たくさんの列を描く)
    await setLeft(6000)
    await click('narrow-all')
    await snap('narrow on at 6000')
    for (const dx of [400, 400, 400, 2000, -3000]) await wheel(dx)
    await setLeft('max')
    await clickCell('*first-visible-center*', 2)
    await press('Home')
    await snap('narrow Home')
    await press('End')
    await snap('narrow End')
    await press('Control+ArrowLeft')
    await snap('narrow Ctrl+Left')
    await setLeft(1000)
    await click('narrow-all')
    await snap('narrow off at 1000')
    await setLeft('max')
    await wheel(-700)
  }

  await snap('final')
  fs.writeFileSync(path.join(OUT, `${label}.json`), JSON.stringify(steps, null, 1))
  console.log(`\n${label}: ${steps.length} steps`)
  await browser.close()
})().catch((e) => {
  console.error('\nRUN FAILED', label, e)
  process.exit(1)
})