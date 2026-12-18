// ダイアログの表の選択エディタ(候補 3,000 件)の一覧を、前後の版で同じ操作をして比べる。
// 使い方: node editor.cjs <label> <URL> [dsf]
const { chromium } = require('playwright')
const path = require('path')
const fs = require('fs')
const [label, url, dsfArg = '1'] = process.argv.slice(2)
const DLG = '[data-testid=dialog] .ssg-root'
let steps = []
;(async () => {
  const browser = await chromium.launch()
  const context = await browser.newContext({ viewport: { width: 1400, height: 900 }, deviceScaleFactor: Number(dsfArg) })
  await context.addInitScript({ path: path.join(__dirname, 'page-helpers.js') })
  const page = await context.newPage()
  let errors = []
  page.on('pageerror', (e) => errors.push('pageerror: ' + String(e)))
  page.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') errors.push(m.type() + ': ' + m.text().slice(0, 200)) })
  await page.goto(url)
  await page.waitForSelector('[data-testid=grid-panel] .ssg-scroll-container')
  const settle = () => page.evaluate((r) => window.__h.settle(r, { extra: 'listbox' }), DLG)
  async function snap(name) {
    const st = await settle()
    const lb = await page.evaluate(() => window.__h.collectListbox())
    const cell = await page.evaluate(() => {
      const g = window.__small
      const a = g.getActiveCell()
      return a
    })
    steps.push({ name, settle: st, lb, active: cell, errors })
    errors = []
    process.stdout.write('.')
  }
  async function wheelList(dy) {
    const pt = await page.evaluate(() => {
      const lb = [...document.querySelectorAll('[role=listbox]')].find((e) => e.getClientRects().length > 0)
      const b = lb.getBoundingClientRect()
      return { x: b.left + b.width / 2, y: b.top + b.height / 2 }
    })
    await page.mouse.move(pt.x, pt.y)
    await page.mouse.wheel(0, dy)
    await snap(`list wheel ${dy}`)
  }
  async function setListTop(v) {
    await page.evaluate((v) => {
      const lb = [...document.querySelectorAll('[role=listbox]')].find((e) => e.getClientRects().length > 0)
      lb.scrollTop = v === 'max' ? lb.scrollHeight : v
    }, v)
    await snap(`list scrollTop=${v}`)
  }
  async function openCell(key, row) {
    await page.evaluate(([k, r]) => {
      const g = window.__small
      g.scrollToCell(r, g.getColIndex(k), { align: 'center' })
    }, [key, row])
    await page.evaluate((r) => window.__h.settle(r, {}), DLG)
    const pt = await page.evaluate(([k, r]) => {
      const root = document.querySelector('[data-testid=dialog] .ssg-root')
      const row = [...root.querySelectorAll('.ssg-body-row[data-pane=center]')].find((e) => e.getAttribute('aria-rowindex') === String(r + 2))
      const c = row.querySelector(`[data-ssg-col-key="${k}"]`)
      const b = c.getBoundingClientRect()
      return { x: b.left + b.width / 2, y: b.top + b.height / 2 }
    }, [key, row])
    await page.mouse.click(pt.x, pt.y)
    await snap(`click ${key} row ${row}`)
  }
  const press = async (k, n = 1, name) => { for (let i = 0; i < n; i++) await page.keyboard.press(k); await snap(name ?? `${k} x${n}`) }

  await page.locator('[data-testid=open-dialog]').click()
  await page.waitForSelector(DLG + ' .ssg-scroll-container')
  // 検索できる選択(s3)
  await openCell('s3', 5)
  await press('Enter', 1, 's3 Enter (open)')
  await wheelList(100)
  await wheelList(1000)
  await wheelList(30000)
  await setListTop(41000)
  await setListTop('max')
  await setListTop(12345)
  await setListTop(0)
  await press('PageDown', 6)
  await press('ArrowDown', 3)
  await press('PageUp', 2)
  await page.keyboard.press('Control+a')
  await page.keyboard.type('ナット-1')
  await snap('s3 type ナット-1')
  await wheelList(600)
  await setListTop('max')
  await press('ArrowDown', 2)
  await page.keyboard.press('Control+a')
  await page.keyboard.type('ベアリング')
  await snap('s3 type ベアリング')
  await setListTop('max')
  await press('ArrowUp', 1)
  await press('Enter', 1, 's3 commit')
  // もう一度開いて、マウスで候補を押す
  await openCell('s3', 9)
  await press('F2', 1, 's3 F2 (open)')
  await wheelList(2400)
  {
    const pt = await page.evaluate(() => {
      const lb = [...document.querySelectorAll('[role=listbox]')].find((e) => e.getClientRects().length > 0)
      const lr = lb.getBoundingClientRect()
      const o = [...lb.querySelectorAll('[role=option]')].find((o) => o.getBoundingClientRect().top > lr.top + 40)
      const b = o.getBoundingClientRect()
      return { x: b.left + 20, y: b.top + b.height / 2, t: o.textContent }
    })
    await page.mouse.click(pt.x, pt.y)
    await snap('s3 click option ' + pt.t.trim().slice(0, 14))
  }
  // 検索の無い選択(s4)
  await openCell('s4', 3)
  await press('Enter', 1, 's4 Enter (open)')
  await wheelList(100)
  await wheelList(5000)
  await setListTop('max')
  await setListTop(30000)
  await press('ArrowDown', 4)
  await press('PageDown', 3)
  await press('Home', 1)
  await press('End', 1)
  await setListTop(0)
  await press('Escape', 1, 's4 Escape')
  await openCell('s4', 4)
  await press('F2', 1, 's4 F2')
  await setListTop(51234)
  {
    const pt = await page.evaluate(() => {
      const lb = [...document.querySelectorAll('[role=listbox]')].find((e) => e.getClientRects().length > 0)
      const lr = lb.getBoundingClientRect()
      const o = [...lb.querySelectorAll('[role=option]')].find((o) => o.getBoundingClientRect().top > lr.top + 40)
      const b = o.getBoundingClientRect()
      return { x: b.left + 20, y: b.top + b.height / 2, t: o.textContent }
    })
    await page.mouse.move(pt.x, pt.y - 5)
    await page.mouse.move(pt.x, pt.y)
    await snap('s4 hover option')
    await page.mouse.click(pt.x, pt.y)
    await snap('s4 click option ' + pt.t.trim().slice(0, 14))
  }
  const vals = await page.evaluate(() => {
    const d = window.__small.getExportData({ scope: 'view' })
    return d
  }).catch((e) => 'getExportData failed: ' + e)
  steps.push({ name: 'values', vals: typeof vals === 'string' ? vals : JSON.stringify(vals).slice(0, 0) })
  const cellText = await page.evaluate(() => {
    const root = document.querySelector('[data-testid=dialog] .ssg-root')
    const pick = (k, r) => {
      const row = [...root.querySelectorAll('.ssg-body-row[data-pane=center]')].find((e) => e.getAttribute('aria-rowindex') === String(r + 2))
      return row?.querySelector(`[data-ssg-col-key="${k}"]`)?.textContent ?? null
    }
    window.__small.scrollToCell(5, window.__small.getColIndex('s3'), { align: 'center' })
    return null
  })
  await page.evaluate((r) => window.__h.settle(r, {}), DLG)
  const texts = await page.evaluate(() => {
    const root = document.querySelector('[data-testid=dialog] .ssg-root')
    const out = {}
    for (const [k, r] of [['s3', 5], ['s3', 9], ['s4', 3], ['s4', 4]]) {
      const row = [...root.querySelectorAll('.ssg-body-row[data-pane=center]')].find((e) => e.getAttribute('aria-rowindex') === String(r + 2))
      out[k + '@' + r] = row?.querySelector(`[data-ssg-col-key="${k}"]`)?.textContent ?? null
    }
    return out
  })
  steps.push({ name: 'cell texts', texts, errors })
  fs.writeFileSync(path.join(__dirname, 'results', label + '.json'), JSON.stringify(steps, null, 1))
  console.log(`\n${label}: ${steps.length} steps`)
  await browser.close()
})().catch((e) => { fs.writeFileSync(path.join(__dirname, 'results', label + '.json'), JSON.stringify(steps, null, 1)); console.log('RUN FAILED', label, String(e).slice(0, 300)); process.exit(1) })