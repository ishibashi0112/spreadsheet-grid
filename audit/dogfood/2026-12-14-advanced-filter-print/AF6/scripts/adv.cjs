// 詳細フィルターと印刷を実ブラウザで(tarball の版だけ)。node scripts/adv.cjs <baseUrl> <outName>
const { chromium } = require('playwright')
const fs = require('fs')
const path = require('path')
const base = process.argv[2]
const outDir = path.join(__dirname, '..', 'out', process.argv[3] || 'adv')
fs.mkdirSync(outDir, { recursive: true })
const report = []
const rec = (name, data) => {
  report.push({ name, ...data })
  console.log(`- ${name}: ${JSON.stringify(data).slice(0, 700)}`)
}

;(async () => {
  const browser = await chromium.launch()
  const context = await browser.newContext({ viewport: { width: 1400, height: 800 }, deviceScaleFactor: 1 })
  await context.addInitScript(() => {
    window.__printed = []
    const desc = Object.getOwnPropertyDescriptor(HTMLIFrameElement.prototype, 'contentWindow')
    Object.defineProperty(HTMLIFrameElement.prototype, 'contentWindow', {
      configurable: true,
      get() {
        const w = desc.get.call(this)
        if (w && !w.__p) {
          try {
            w.__p = true
            w.print = () => {
              window.__printed.push({ html: w.document.documentElement.outerHTML })
              setTimeout(() => w.dispatchEvent(new Event('afterprint')), 200)
            }
          } catch {}
        }
        return w
      },
    })
  })
  const page = await context.newPage()
  const consoleMsgs = []
  page.on('console', (m) => {
    if (m.type() === 'debug' || m.text().includes('React DevTools')) return
    consoleMsgs.push(`${m.type()}: ${m.text().slice(0, 400)}`)
  })
  page.on('pageerror', (e) => consoleMsgs.push(`pageerror: ${e.message}`))
  await page.goto(`${base}/?view=adv`)
  await page.waitForSelector('.ssg-root')
  await page.waitForTimeout(800)

  let cursor = 0
  const look = async (name, expectFn) => {
    await page.waitForTimeout(350)
    const data = await page.evaluate(
      ({ cursor, expectSrc }) => {
        const ids = window.__grid.getExportData().rows.map((r) => r[0].value)
        let expected = null
        if (expectSrc) {
          const fn = new Function('rows', `return (${expectSrc})(rows)`)
          expected = fn(window.__rows)
        }
        const logs = window.__log.slice(cursor)
        const a = document.activeElement
        const panel = document.querySelector('[role="dialog"][aria-label="ツールパネル"]')
        const chipBar = document.querySelector('.ssg-filter-chip-bar')
        const af = window.__grid.getState().filters
        return {
          shown: ids.length,
          expected: expected ? expected.length : null,
          same: expected ? JSON.stringify([...ids].sort()) === JSON.stringify([...expected].sort()) : null,
          missing: expected ? expected.filter((x) => !ids.includes(x)).slice(0, 5) : null,
          extra: expected ? ids.filter((x) => !expected.includes(x)).slice(0, 5) : null,
          logs: logs.map((l) => l.type.split(':').pop()),
          lastFilters: [...logs].reverse().find((l) => l.type.endsWith('onFiltersChange'))?.payload ?? null,
          filters: af,
          active: a ? `${a.tagName}[${a.getAttribute('aria-label') ?? ''}].${String(a.className).split(' ')[0]}` : null,
          chips: chipBar ? chipBar.innerText.replace(/\n/g, ' | ') : null,
          top: document.querySelector('.ssg-root').innerText.split('\n').slice(0, 4).join(' | '),
          dirty: panel ? (panel.innerText.match(/適用していない変更があります|表の絞り込みと同じです/) || [null])[0] : null,
          cursor: window.__log.length,
        }
      },
      { cursor, expectSrc: expectFn ? expectFn.toString() : null },
    )
    cursor = data.cursor
    delete data.cursor
    rec(name, data)
    await page.screenshot({ path: path.join(outDir, `${String(report.length).padStart(2, '0')}-${name}.png`) })
    return data
  }

  // 1. 開く(ハンドル)
  await page.getByRole('button', { name: '詳細フィルター', exact: true }).click()
  await page.waitForTimeout(500)
  await look('open')
  // 2. 地域 のどれか 関東
  await page.getByRole('button', { name: '+ 条件' }).click()
  const row1 = page.getByRole('group', { name: '条件 1' })
  await row1.getByLabel('列', { exact: true }).selectOption({ label: '地域' })
  await row1.getByRole('button', { name: '関東', exact: true }).click()
  await look('draft-area')
  // 3. 金額 以上 300000(1 文字ずつ)
  await page.getByRole('button', { name: '+ 条件' }).click()
  const row2 = page.getByRole('group', { name: '条件 2' })
  await row2.getByLabel('列', { exact: true }).selectOption({ label: '金額' })
  await row2.getByLabel('条件', { exact: true }).selectOption({ label: '以上' })
  await row2.getByLabel('値', { exact: true }).click()
  await page.keyboard.type('300000', { delay: 25 })
  await page.getByLabel('すべて の条件に合う行').selectOption({ label: 'いずれか' })
  await look('draft-or')
  // 4. 閉じて開き直す → 下書きは残る
  await page.keyboard.press('Escape')
  await page.waitForTimeout(300)
  await look('closed-with-draft')
  await page.getByRole('button', { name: '詳細フィルター', exact: true }).click()
  await page.waitForTimeout(500)
  const draftKept = await page.getByRole('group', { name: '条件 2' }).getByLabel('値', { exact: true }).inputValue().catch(() => null)
  rec('reopen-draft-value', { draftKept })
  // 5. 適用
  await page.getByRole('button', { name: '適用', exact: true }).click()
  await look('applied-or', (rows) => rows.filter((r) => r.area === '関東' || (r.amount !== null && r.amount >= 300000)).map((r) => r.id))
  // 6. 見出しの欄(数量 >=50)と「かつ」
  await page.keyboard.press('Escape')
  await page.getByRole('textbox', { name: '数量 のフィルター' }).click()
  await page.keyboard.type('>=50', { delay: 25 })
  await page.keyboard.press('Enter')
  await look('and-header', (rows) =>
    rows.filter((r) => (r.area === '関東' || (r.amount !== null && r.amount >= 300000)) && r.qty !== null && r.qty >= 50).map((r) => r.id),
  )
  // 7. 全体の検索
  await page.getByRole('textbox', { name: 'グローバルフィルター' }).click()
  await page.keyboard.type('商事', { delay: 25 })
  await page.waitForTimeout(600)
  await look('and-global', (rows) =>
    rows
      .filter((r) => (r.area === '関東' || (r.amount !== null && r.amount >= 300000)) && r.qty !== null && r.qty >= 50)
      .filter((r) => Object.values(r).some((v) => String(v ?? '').includes('商事')))
      .map((r) => r.id),
  )
  // 検索と見出しの欄を外す
  await page.evaluate(() => window.__grid.applyState({ filters: { globalText: '' } }))
  await page.getByRole('textbox', { name: '数量 のフィルター' }).click()
  await page.keyboard.press('Control+a')
  await page.keyboard.press('Backspace')
  await page.keyboard.press('Enter')
  await page.waitForTimeout(1500)
  await look('back-to-or', (rows) => rows.filter((r) => r.area === '関東' || (r.amount !== null && r.amount >= 300000)).map((r) => r.id))
  // 8. まとまり(外は いずれか → 中は かつ)。状態 のどれでもない 取消 / 備考 空白でない
  await page.getByRole('button', { name: '詳細フィルター', exact: true }).click()
  await page.waitForTimeout(400)
  await page.getByRole('button', { name: '+ まとまり' }).click()
  await page.waitForTimeout(300)
  const groupHtml = await page.locator('.ssg-advanced-filter-group, [data-ssg-advanced-filter-group]').first().evaluate((el) => el.outerHTML.slice(0, 1500)).catch(() => 'no group element')
  rec('group-html', { groupHtml })
  await page.screenshot({ path: path.join(outDir, 'group-added.png') })
  // まとまりの中の行(条件 1 が 2 つある: 外の条件 1 とまとまりの中の条件 1)
  const groups = page.locator('[role="group"][aria-label^="まとまり"], .ssg-advanced-filter-group')
  rec('group-count', { count: await groups.count() })
  results: {
    const g = groups.first()
    const gr1 = g.getByRole('group', { name: '条件 1' })
    if (!(await gr1.count())) {
      const addInGroup = g.getByRole('button', { name: '+ 条件' })
      if (await addInGroup.count()) await addInGroup.click()
    }
    const inner1 = g.getByRole('group', { name: '条件 1' })
    rec('inner-row-count', { count: await inner1.count() })
    if (!(await inner1.count())) break results
    await inner1.getByLabel('列', { exact: true }).selectOption({ label: '状態' })
    await inner1.getByLabel('条件', { exact: true }).selectOption({ label: 'のどれでもない' })
    await inner1.getByRole('button', { name: '取消', exact: true }).click()
    await g.getByRole('button', { name: '+ 条件' }).click()
    const inner2 = g.getByRole('group', { name: '条件 2' })
    await inner2.getByLabel('列', { exact: true }).selectOption({ label: '備考' })
    await inner2.getByLabel('条件', { exact: true }).selectOption({ label: '空白でない' })
    await look('group-draft', null)
    await page.getByRole('button', { name: '適用', exact: true }).click()
    await look('group-applied', (rows) =>
      rows
        .filter((r) => r.area === '関東' || (r.amount !== null && r.amount >= 300000) || (r.status !== '取消' && r.note !== ''))
        .map((r) => r.id),
    )
  }
  // 9. 否定: 顧客名 を含まない 商事(空白も残る)を applyState で
  await page.evaluate(() =>
    window.__grid.applyState({
      filters: {
        advancedFilter: {
          join: 'and',
          items: [
            { columnKey: 'customer', filter: { kind: 'textSet', condition: { mode: 'contains', value: '商事' }, set: null }, not: true },
            {
              join: 'or',
              items: [
                { columnKey: 'orderedAt', filter: { kind: 'dateSet', condition: { mode: 'range', from: '2026-03-01', to: '2026-03-31' }, set: null } },
                { columnKey: 'qty', filter: { kind: 'number', raw: '10 未満', parsed: { mode: 'comparison', operator: '<', value: 10 } } },
              ],
            },
          ],
        },
      },
    }),
  )
  await look('apply-state-not-range', (rows) =>
    rows
      .filter((r) => !r.customer.includes('商事'))
      .filter((r) => (r.orderedAt !== null && r.orderedAt >= '2026-03-01' && r.orderedAt <= '2026-03-31') || (r.qty !== null && r.qty < 10))
      .map((r) => r.id),
  )
  await page.screenshot({ path: path.join(outDir, 'apply-state-builder.png') })
  // 10. columnFilters だけを渡す → 詳細フィルターは外れる
  await page.evaluate(() => window.__grid.applyState({ filters: { columnFilters: { area: { kind: 'set', mode: 'include', values: ['九州'] } } } }))
  await look('apply-columnFilters-only', (rows) => rows.filter((r) => r.area === '九州').map((r) => r.id))
  // 11. globalText だけ → 詳細フィルターはそのまま
  await page.evaluate(() =>
    window.__grid.applyState({
      filters: { advancedFilter: { join: 'or', items: [{ columnKey: 'owner', filter: { kind: 'select', value: '佐藤' } }, { columnKey: 'owner', filter: { kind: 'select', value: '鈴木' } }] } },
    }),
  )
  await look('apply-adv-select-or', (rows) => rows.filter((r) => r.area === '九州' && (r.owner === '佐藤' || r.owner === '鈴木')).map((r) => r.id))
  await page.evaluate(() => window.__grid.applyState({ filters: { globalText: '' } }))
  await look('apply-globalText-only-keeps')
  // 12. ツールパネルの「すべてクリア」は列フィルターだけ
  await page.getByRole('button', { name: '詳細フィルター', exact: true }).click()
  await page.waitForTimeout(400)
  await page.locator('.ssg-filter-manage-clear-all').click()
  await look('toolpanel-clear-all', (rows) => rows.filter((r) => r.owner === '佐藤' || r.owner === '鈴木').map((r) => r.id))
  await page.keyboard.press('Escape')
  // 13. チップバーの「すべてクリア」は詳細も
  await page.locator('.ssg-filter-chip-bar button', { hasText: 'すべてクリア' }).first().click()
  await look('chipbar-clear-all', (rows) => rows.map((r) => r.id))
  // 14. IME: 文字の条件の値で変換中の Enter
  await page.getByRole('button', { name: '詳細フィルター', exact: true }).click()
  await page.waitForTimeout(400)
  await page.getByRole('button', { name: '+ 条件' }).click()
  const r1 = page.getByRole('group', { name: '条件 1' })
  await r1.getByLabel('列', { exact: true }).selectOption({ label: '顧客名' })
  await r1.getByLabel('値', { exact: true }).click()
  const cdp = await context.newCDPSession(page)
  await cdp.send('Input.imeSetComposition', { text: 'しょうじ', selectionStart: 4, selectionEnd: 4 })
  await page.keyboard.press('Enter')
  await look('ime-enter-during-composition')
  await cdp.send('Input.insertText', { text: '商事' })
  await page.keyboard.press('Enter')
  await look('enter-after-commit', (rows) => rows.filter((r) => r.customer.includes('商事')).map((r) => r.id))
  // 15. チップの × で外す → 下書きは捨てる
  const chip = page.locator('.ssg-filter-chip-bar').getByRole('button', { name: '詳細フィルターを外す' })
  rec('chip-x-count', { count: await chip.count() })
  if (await chip.count()) await chip.first().click()
  await look('chip-x', (rows) => rows.map((r) => r.id))
  // 16. 印刷(詳細を掛けて)
  await page.evaluate(() =>
    window.__grid.applyState({
      filters: { advancedFilter: { join: 'or', items: [{ columnKey: 'area', filter: { kind: 'set', values: ['四国'] } }, { columnKey: 'qty', filter: { kind: 'number', raw: '115 以上', parsed: { mode: 'comparison', operator: '>=', value: 115 } } }] } },
    }),
  )
  await page.waitForTimeout(400)
  await page.getByRole('button', { name: '印刷', exact: true }).click()
  await page.waitForTimeout(1200)
  const pr = await page.evaluate(() => ({ n: window.__printed.length, log: window.__log.filter((l) => l.type === 'adv:print').map((l) => l.payload), active: document.activeElement?.tagName + '[' + (document.activeElement?.textContent || '').slice(0, 10) + ']', iframes: document.querySelectorAll('iframe').length, out: document.querySelector('output')?.textContent }))
  rec('print-button', pr)
  const html = await page.evaluate(() => window.__printed.at(-1)?.html ?? '')
  fs.writeFileSync(path.join(outDir, 'print-adv.html'), html)
  const summaryText = await page.evaluate((h) => { const d = new DOMParser().parseFromString(h, 'text/html'); return { title: d.querySelector('.ssg-print-title')?.textContent, summary: d.querySelector('.ssg-print-summary')?.textContent, rows: d.querySelectorAll('tbody tr').length, last: d.querySelector('tbody tr:last-child')?.textContent } }, html)
  rec('print-content', summaryText)
  // 17. Ctrl+P(表の中・エディタの中・外)
  await page.locator('[data-pane="center"].ssg-body-row').first().locator('.ssg-body-cell').nth(4).click()
  const before = await page.evaluate(() => window.__printed.length)
  await page.keyboard.press('Control+p')
  await page.waitForTimeout(1000)
  rec('ctrlp-grid', { printed: (await page.evaluate(() => window.__printed.length)) - before, active: await page.evaluate(() => document.activeElement?.className) })
  // エディタの中(数量を 777 に打ちかけ)
  await page.locator('[data-pane="center"].ssg-body-row').first().locator('.ssg-body-cell').nth(3).click()
  await page.keyboard.press('F2')
  await page.keyboard.press('Control+a')
  await page.keyboard.type('777', { delay: 20 })
  await page.keyboard.press('Control+p')
  await page.waitForTimeout(1000)
  const ed = await page.evaluate(() => ({ n: window.__printed.length, has777: (window.__printed.at(-1)?.html ?? '').includes('>777<'), active: document.activeElement?.className }))
  rec('ctrlp-editor', ed)
  await page.getByRole('button', { name: '詳細フィルター', exact: true }).focus()
  const b2 = await page.evaluate(() => window.__printed.length)
  await page.keyboard.press('Control+p')
  await page.waitForTimeout(600)
  rec('ctrlp-outside', { printed: (await page.evaluate(() => window.__printed.length)) - b2 })

  rec('console', { consoleMsgs })
  fs.writeFileSync(path.join(outDir, 'report.json'), JSON.stringify(report, null, 1))
  await browser.close()
})().catch((e) => {
  console.error(e)
  process.exit(1)
})
