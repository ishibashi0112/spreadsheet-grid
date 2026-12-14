// 同じ操作を公開版 1.20.0 / tarball で行い、記録を out/<variant>/ に書く。
// 使い方: node scripts/record.cjs <variant> <baseUrl> [views,...]
const { chromium } = require('playwright')
const fs = require('fs')
const path = require('path')

const variant = process.argv[2]
const base = process.argv[3]
const only = (process.argv[4] || '').split(',').filter(Boolean)
const outDir = path.join(__dirname, '..', 'out', variant)
fs.mkdirSync(outDir, { recursive: true })

const INIT = () => {
  window.__clip = []
  window.__keys = []
  window.__printCalls = 0
  const origPrint = window.print
  window.print = function () {
    window.__printCalls++
  }
  window.addEventListener('keydown', (e) => {
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'p') {
      const rec = {
        immediate: e.defaultPrevented,
        target: (e.target && (e.target.getAttribute?.('aria-label') || e.target.className || e.target.tagName)) + '',
      }
      window.__keys.push(rec)
      setTimeout(() => {
        rec.later = e.defaultPrevented
        rec.iframes = document.querySelectorAll('iframe').length
      }, 50)
    }
  })
  if (navigator.clipboard) {
    const cb = navigator.clipboard
    const w = cb.write?.bind(cb)
    const wt = cb.writeText?.bind(cb)
    cb.writeText = async (text) => {
      window.__clip.push({ kind: 'writeText', text })
      return wt ? wt(text).catch(() => {}) : undefined
    }
    cb.write = async (items) => {
      const rec = { kind: 'write', items: [] }
      window.__clip.push(rec)
      for (const item of items) {
        const entry = {}
        for (const type of item.types) {
          const blob = await item.getType(type)
          entry[type] = await blob.text()
        }
        rec.items.push(entry)
      }
      return w ? w(items).catch(() => {}) : undefined
    }
  }
  void origPrint
}

async function main() {
  const browser = await chromium.launch()
  const results = {}
  const consoleMsgs = []

  async function openView(view, extra = '') {
    const context = await browser.newContext({ viewport: { width: 1400, height: 800 }, deviceScaleFactor: 1, reducedMotion: process.env.RM === '1' ? 'reduce' : 'no-preference' })
    await context.grantPermissions(['clipboard-read', 'clipboard-write'], { origin: base })
    await context.addInitScript(INIT)
    const page = await context.newPage()
    page.on('console', (m) => {
      if (m.type() === 'debug' || m.text().includes('React DevTools')) return
      consoleMsgs.push({ view, type: m.type(), text: m.text().slice(0, 500) })
    })
    page.on('pageerror', (e) => consoleMsgs.push({ view, type: 'pageerror', text: e.message }))
    await page.goto(`${base}/?view=${view}${extra}`)
    await page.waitForSelector('.ssg-root')
    await page.waitForTimeout(800)
    let logCursor = 0
    let clipCursor = 0
    let keyCursor = 0
    const steps = []
    const snap = async (name, opts = {}) => {
      await page.waitForTimeout(opts.wait ?? 450)
      const data = await page.evaluate(
        ({ logCursor, clipCursor, keyCursor }) => {
          const root = document.querySelector('.ssg-root')
          const pops = [...document.querySelectorAll('[role="dialog"],[role="menu"],[role="listbox"]')]
            .filter((el) => !root.contains(el) || el.closest('.ssg-root') === null)
            .map((el) => el.innerText)
          const a = document.activeElement
          const active = a
            ? `${a.tagName.toLowerCase()}${a.getAttribute('role') ? '[role=' + a.getAttribute('role') + ']' : ''}${a.getAttribute('aria-label') ? '[' + a.getAttribute('aria-label') + ']' : ''}.${String(a.className).split(' ')[0]}`
            : null
          let state = null
          let csv = null
          try {
            state = window.__grid?.getState() ?? null
          } catch (e) {
            state = 'ERR ' + e.message
          }
          try {
            csv = window.__grid?.exportCsv() ?? null
          } catch (e) {
            csv = 'ERR ' + e.message
          }
          const html = document.body.innerHTML
          return {
            rootText: root ? root.innerText : null,
            outsideText: [...document.querySelectorAll('.ssg-ask')].map((el) => el.innerText),
            pops,
            active,
            state,
            csv,
            logs: window.__log.slice(logCursor),
            clip: window.__clip.slice(clipCursor),
            keys: window.__keys.slice(keyCursor),
            printCalls: window.__printCalls,
            iframes: document.querySelectorAll('iframe').length,
            html,
            cursors: [window.__log.length, window.__clip.length, window.__keys.length],
          }
        },
        { logCursor, clipCursor, keyCursor },
      )
      ;[logCursor, clipCursor, keyCursor] = data.cursors
      delete data.cursors
      const shot = `${view}-${String(steps.length).padStart(2, '0')}-${name}.png`
      await page.screenshot({ path: path.join(outDir, shot) })
      fs.writeFileSync(path.join(outDir, `${view}-${String(steps.length).padStart(2, '0')}-${name}.html`), data.html)
      delete data.html
      steps.push({ name, shot, ...data })
      return data
    }
    return { page, context, snap, steps }
  }

  const cell = (page, rowIndexInView, colTitle) =>
    page.locator(`[data-pane] .ssg-body-row`).nth(0) // 未使用

  async function typeInto(page, locator, text) {
    await locator.click()
    await page.keyboard.type(text, { delay: 30 })
  }

  async function clickCellText(page, text) {
    await page.locator('.ssg-body-cell', { hasText: text }).first().click()
  }

  // ---------- main ----------
  if (!only.length || only.includes('main')) {
    const { page, context, snap, steps } = await openView('main')
    await snap('initial')
    // 1. 見出しの欄(文字)に 1 文字ずつ
    await typeInto(page, page.getByRole('textbox', { name: '顧客名 のフィルター' }), '商事')
    await page.keyboard.press('Enter')
    await snap('header-text')
    // 2. 数の式
    await typeInto(page, page.getByRole('textbox', { name: '数量 のフィルター' }), '>=50')
    await page.keyboard.press('Enter')
    await snap('header-number')
    // 3. 地域の set を欄のボタンから(関東と近畿だけ)
    await page.getByRole('button', { name: /^地域 のフィルター/ }).click()
    await page.waitForTimeout(500)
    await page.locator('label.ssg-filter-selectall').click()
    await page.locator('label.ssg-filter-option', { hasText: '関東' }).click()
    await page.locator('label.ssg-filter-option', { hasText: '近畿' }).click()
    await snap('set-popover-open')
    await page.locator('.ssg-filter-btn-primary', { hasText: '閉じる' }).click()
    await snap('set-applied')
    // 4. 全体の検索
    await typeInto(page, page.getByRole('textbox', { name: 'グローバルフィルター' }), '青葉')
    await snap('global', { wait: 900 })
    // 5. チップの ×(最初のチップ)
    const chipClose = page.locator('.ssg-filter-chip-bar button[aria-label*="解除"], .ssg-filter-chip-bar .ssg-filter-chip-remove, .ssg-filter-chip-bar button').filter({ hasText: '×' })
    const chipCount = await chipClose.count()
    steps.push({ name: 'chip-close-count', chipCount })
    if (chipCount > 0) await chipClose.first().click()
    await snap('chip-x')
    // 6. ツールパネル(上部バーの絞り込みのチップ)
    await page.locator('.ssg-bar-chip--action', { hasText: '絞り込み' }).click()
    await snap('toolpanel-open', { wait: 700 })
    await page.getByRole('tab', { name: '列' }).click()
    await snap('toolpanel-columns')
    await page.getByRole('tab', { name: '並び替え' }).click()
    await snap('toolpanel-sort')
    await page.getByRole('tab', { name: 'フィルター' }).click()
    await snap('toolpanel-filters')
    await page.locator('.ssg-filter-manage-clear-all').click()
    await snap('toolpanel-clear-all')
    await page.keyboard.press('Escape')
    await snap('toolpanel-closed')
    // 7. applyState: columnFilters だけ
    await page.evaluate(() =>
      window.__grid.applyState({
        filters: { columnFilters: { area: { kind: 'set', mode: 'include', values: ['東北', '九州'] } } },
      }),
    )
    await snap('apply-columnFilters-only')
    // 8. applyState: globalText だけ
    await page.evaluate(() => window.__grid.applyState({ filters: { globalText: '光洋' } }))
    await snap('apply-globalText-only')
    // 9. 2 つの条件(数量 < 10 or >= 110)
    await page.evaluate(() =>
      window.__grid.applyState({
        filters: {
          globalText: '',
          columnFilters: {
            qty: {
              kind: 'number',
              raw: '10 未満',
              parsed: { mode: 'comparison', operator: '<', value: 10 },
              second: { join: 'or', condition: { mode: 'comparison', operator: '>=', value: 110 } },
            },
          },
        },
      }),
    )
    await snap('apply-two-conditions')
    // 10. 金額の列メニュー → フィルター… → 2 つ目の条件を画面で
    await page.getByRole('columnheader', { name: /金額/ }).first().hover()
    await page.getByRole('button', { name: '金額 の列メニュー' }).click()
    await page.getByRole('menuitem', { name: /フィルター…/ }).first().click()
    await page.waitForTimeout(500)
    await page.getByLabel('条件の演算子').first().selectOption({ label: '以上' })
    await page.getByLabel('条件の値').first().click()
    await page.keyboard.type('500000', { delay: 20 })
    await snap('amount-first-typed')
    await page.locator('.ssg-filter-add-cond').click()
    await page.waitForTimeout(300)
    await snap('amount-two-cond-ui')
    const ops = page.getByLabel('条件の演算子')
    steps.push({ name: 'amount-op-count', count: await ops.count() })
    if ((await ops.count()) > 1) {
      await page.getByRole('button', { name: 'または(OR)' }).click().catch(() => page.locator('button', { hasText: 'または' }).first().click())
      await ops.nth(1).selectOption({ label: '未満' })
      await page.getByLabel('条件の値').nth(1).click()
      await page.keyboard.type('20000', { delay: 20 })
    }
    await snap('amount-two-cond-filled')
    await page.locator('.ssg-filter-btn-primary', { hasText: '閉じる' }).click()
    await snap('amount-closed')
    // 11. チップバーのすべてクリア
    const clearAll = page.locator('.ssg-filter-chip-bar button', { hasText: 'すべてクリア' })
    steps.push({ name: 'chipbar-clearall-count', count: await clearAll.count() })
    if (await clearAll.count()) await clearAll.first().click()
    await snap('chipbar-clear-all')
    // 12. 並べ替え(列メニュー)
    await page.getByRole('columnheader', { name: /受注日/ }).first().hover()
    await page.getByRole('button', { name: '受注日 の列メニュー' }).click()
    await page.getByRole('menuitemradio', { name: /降順/ }).click()
    await snap('sort-desc')
    // 13. Ctrl+P 表の中(セルを押してから)と外
    await page.locator('[data-pane="center"].ssg-body-row').first().locator('.ssg-body-cell').first().click()
    await page.keyboard.press('Control+p')
    await snap('ctrlp-inside', { wait: 300 })
    await page.getByRole('textbox', { name: 'メモ(グリッドの外)' }).click()
    await page.keyboard.press('Control+p')
    await snap('ctrlp-outside', { wait: 300 })
    // エディタの中の Ctrl+P
    await page.locator('[data-pane="center"].ssg-body-row').first().locator('.ssg-body-cell').first().click()
    await page.keyboard.press('F2')
    await page.keyboard.type('X', { delay: 20 })
    await page.keyboard.press('Control+p')
    await snap('ctrlp-in-editor', { wait: 300 })
    await page.keyboard.press('Escape')
    // 14. 書式つきのコピー(Shift+クリックで範囲)
    await page.locator('[data-pane="center"].ssg-body-row').first().locator('.ssg-body-cell').first().click()
    await page.keyboard.press('Shift+ArrowRight')
    await page.keyboard.press('Shift+ArrowRight')
    await page.keyboard.press('Shift+ArrowDown')
    await page.keyboard.press('Control+c')
    await snap('rich-copy', { wait: 600 })
    // 15. 編集で値を変えて絞り込みとの関係
    await page.evaluate(() =>
      window.__grid.applyState({
        filters: { globalText: '', columnFilters: { area: { kind: 'set', mode: 'include', values: ['関東'] } } },
        sort: [],
      }),
    )
    await snap('apply-area-kanto')
    const firstRowCell = page.locator('[data-pane="center"].ssg-body-row').first().locator('.ssg-body-cell').nth(2)
    await firstRowCell.dblclick()
    await page.waitForTimeout(200)
    await page.keyboard.press('Control+a')
    await page.keyboard.type('近畿', { delay: 20 })
    await page.keyboard.press('Enter')
    await snap('edit-area-out-of-filter')
    // 16. 往復
    const before = await page.evaluate(() => JSON.stringify(window.__grid.getState()))
    await page.evaluate(() => window.__grid.applyState(window.__grid.getState()))
    const after = await page.evaluate(() => JSON.stringify(window.__grid.getState()))
    steps.push({ name: 'roundtrip', same: before === after, before, after })
    await snap('roundtrip')
    // 17. getExportData
    const exp = await page.evaluate(() => {
      const d = window.__grid.getExportData()
      return { keys: Object.keys(d), headers: d.headers ?? null, rowCount: d.rows?.length ?? null, first: d.rows?.[0] ?? null }
    })
    steps.push({ name: 'exportData', exp })
    // 18. columnFilters を空に
    await page.evaluate(() => window.__grid.applyState({ filters: { columnFilters: {} } }))
    await snap('apply-empty-columnFilters')
    results.main = steps
    await context.close()
  }

  // ---------- main + initialState ----------
  if (!only.length || only.includes('init')) {
    const { page, context, snap, steps } = await openView('main', '&init=1')
    await snap('initial')
    await page.locator('.ssg-filter-chip-bar button', { hasText: 'すべてクリア' }).first().click()
    await snap('clear-all')
    results.init = steps
    void page
    await context.close()
  }

  // ---------- manual ----------
  if (!only.length || only.includes('manual')) {
    const { page, context, snap, steps } = await openView('manual')
    await snap('initial')
    await page.evaluate(() =>
      window.__grid.applyState({ filters: { columnFilters: { area: { kind: 'set', mode: 'include', values: ['関東'] } } } }),
    )
    await snap('apply-area')
    await typeInto(page, page.getByRole('textbox', { name: 'グローバルフィルター' }), '商事')
    await snap('global', { wait: 900 })
    await page.locator('.ssg-filter-chip-bar button', { hasText: 'すべてクリア' }).first().click()
    await snap('chip-clear-all')
    results.manual = steps
    await context.close()
  }

  // ---------- server ----------
  if (!only.length || only.includes('server')) {
    const { page, context, snap, steps } = await openView('server')
    await snap('initial', { wait: 1200 })
    await typeInto(page, page.getByRole('textbox', { name: '顧客名 のフィルター' }), '商事')
    await page.keyboard.press('Enter')
    await snap('header-text', { wait: 1500 })
    await page.evaluate(() =>
      window.__grid.applyState({ filters: { columnFilters: { area: { kind: 'set', mode: 'include', values: ['関東'] } } } }),
    )
    await snap('apply-area', { wait: 1500 })
    await page.evaluate(() => window.__grid.applyState({ filters: { globalText: '至急' } }))
    await snap('apply-global', { wait: 1500 })
    await page.evaluate(() =>
      window.__grid.applyState({
        filters: {
          columnFilters: {
            amount: { kind: 'numberSet', condition: { mode: 'comparison', operator: '>=', value: 300000 }, set: null },
          },
        },
        sort: [{ columnKey: 'amount', direction: 'desc' }],
      }),
    )
    await snap('apply-amount-sort', { wait: 1500 })
    await page.locator('.ssg-filter-chip-bar button', { hasText: 'すべてクリア' }).first().click()
    await snap('clear-all', { wait: 1500 })
    results.server = steps
    await context.close()
  }

  // ---------- ai ----------
  if (!only.length || only.includes('ai')) {
    const { page, context, snap, steps } = await openView('ai')
    await snap('initial')
    await page.evaluate(() =>
      window.__grid.applyState({
        filters: { columnFilters: { qty: { kind: 'number', raw: '50 以上', parsed: { mode: 'comparison', operator: '>=', value: 50 } } } },
      }),
    )
    await snap('pre-filter')
    const askInput = page.locator('.ssg-ask-input')
    await askInput.click()
    await page.keyboard.type('関東だけ', { delay: 30 })
    await page.keyboard.press('Enter')
    await snap('ask-kanto', { wait: 1200 })
    await askInput.click()
    await page.keyboard.type('さらに30万以上', { delay: 30 })
    await page.keyboard.press('Enter')
    await snap('ask-refine', { wait: 1200 })
    const undo = page.locator('.ssg-ask button', { hasText: '元に戻す' })
    steps.push({ name: 'undo-count', count: await undo.count() })
    if (await undo.count()) await undo.first().click()
    await snap('ask-undo', { wait: 800 })
    results.ai = steps
    await context.close()
  }

  // ---------- group / label / tree ----------
  for (const view of ['group', 'label', 'tree']) {
    if (only.length && !only.includes(view)) continue
    const { page, context, snap, steps } = await openView(view)
    await snap('initial')
    await page.evaluate(() =>
      window.__grid.applyState({
        filters: {
          columnFilters: {
            amount: { kind: 'numberSet', condition: { mode: 'comparison', operator: '>=', value: 400000 }, set: null },
          },
        },
      }),
    )
    await snap('apply-amount')
    await typeInto(page, page.getByRole('textbox', { name: 'グローバルフィルター' }), '商事')
    await snap('global', { wait: 900 })
    await page.locator('.ssg-filter-chip-bar button', { hasText: 'すべてクリア' }).first().click()
    await snap('chip-clear-all')
    results[view] = steps
    await context.close()
  }

  fs.writeFileSync(path.join(outDir, 'results.json'), JSON.stringify({ results, consoleMsgs }, null, 1))
  await browser.close()
  console.log('done', variant, Object.keys(results).join(','), 'console:', consoleMsgs.length)
}
main().catch((e) => {
  console.error(e)
  process.exit(1)
})
