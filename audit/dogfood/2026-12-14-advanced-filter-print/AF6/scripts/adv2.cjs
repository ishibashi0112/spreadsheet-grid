// 詳細フィルターの残り(否定の文・元に戻す・チップの ×・キーボード・全角・未完成の条件)と印刷の残り
const { chromium } = require('playwright')
const fs = require('fs')
const path = require('path')
const base = process.argv[2]
const outDir = path.join(__dirname, '..', 'out', process.argv[3] || 'adv2')
fs.mkdirSync(outDir, { recursive: true })
const rec = (name, data) => console.log(`- ${name}: ${JSON.stringify(data).slice(0, 900)}`)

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
  const msgs = []
  page.on('console', (m) => { if (m.type() !== 'debug' && !m.text().includes('React DevTools')) msgs.push(`${m.type()}: ${m.text().slice(0, 300)}`) })
  page.on('pageerror', (e) => msgs.push(`pageerror: ${e.message}`))
  const state = () => page.evaluate(() => ({ n: window.__grid.getExportData().rows.length, adv: window.__grid.getState().filters.advancedFilter ?? null, chips: document.querySelector('.ssg-filter-chip-bar')?.innerText.replace(/\n/g, ' | ') ?? null, active: `${document.activeElement?.tagName}[${document.activeElement?.getAttribute('aria-label') ?? document.activeElement?.textContent?.slice(0, 12) ?? ''}]`, logs: window.__log.length }))
  await page.goto(`${base}/?view=adv`)
  await page.waitForSelector('.ssg-root')
  await page.waitForTimeout(700)
  const openBtn = page.getByRole('button', { name: '詳細フィルター', exact: true })

  // A. 画面で「顧客名 を含まない 商事」→ チップの文
  await openBtn.click()
  await page.waitForTimeout(400)
  await page.getByRole('button', { name: '+ 条件' }).click()
  let r1 = page.getByRole('group', { name: '条件 1' })
  await r1.getByLabel('列', { exact: true }).selectOption({ label: '顧客名' })
  await r1.getByLabel('条件', { exact: true }).selectOption({ label: 'を含まない' })
  await r1.getByLabel('値', { exact: true }).fill('商事')
  await page.getByRole('button', { name: '適用', exact: true }).click()
  await page.waitForTimeout(400)
  rec('A-ui-not-contains', await state())
  // B. 下書きを変えて「元に戻す」
  await r1.getByLabel('値', { exact: true }).fill('建材')
  await page.waitForTimeout(200)
  const revertEnabled = await page.locator('.ssg-advanced-filter-revert').isEnabled()
  await page.locator('.ssg-advanced-filter-revert').click()
  await page.waitForTimeout(200)
  rec('B-revert', { revertEnabled, value: await r1.getByLabel('値', { exact: true }).inputValue(), ...(await state()) })
  // C. 下書きを変えたままチップの × → 下書きは捨てて新しい条件(なし)を見せる
  await r1.getByLabel('値', { exact: true }).fill('建材')
  await page.locator('.ssg-filter-chip-bar').getByRole('button', { name: '詳細フィルターを外す' }).click()
  await page.waitForTimeout(400)
  const rowsInBuilder = await page.locator('.ssg-advanced-filter-row').count()
  const dirtyText = await page.locator('[role="dialog"]').innerText().then((t) => (t.match(/適用していない変更があります|表の絞り込みと同じです/) || [null])[0]).catch(() => null)
  rec('C-chip-x-with-draft', { rowsInBuilder, dirtyText, ...(await state()) })
  await page.screenshot({ path: path.join(outDir, 'C-chip-x.png') })
  await openBtn.click()
  await page.waitForTimeout(400)
  // D. 全角と 3 桁区切り(金額 以上 ３００,０００)・未完成の条件(値なし)を混ぜて適用
  await page.getByRole('button', { name: '+ 条件' }).click()
  r1 = page.getByRole('group', { name: '条件 1' })
  await r1.getByLabel('列', { exact: true }).selectOption({ label: '金額' })
  await r1.getByLabel('条件', { exact: true }).selectOption({ label: '以上' })
  await r1.getByLabel('値', { exact: true }).fill('３００,０００')
  await page.getByRole('button', { name: '+ 条件' }).click()
  const r2 = page.getByRole('group', { name: '条件 2' })
  await r2.getByLabel('列', { exact: true }).selectOption({ label: '備考' })
  const r2cls = await r2.getAttribute('class')
  const r1cls = await r1.getAttribute('class')
  await page.getByRole('button', { name: '+ 条件' }).click()
  const r3 = page.getByRole('group', { name: '条件 3' })
  await r3.getByLabel('列', { exact: true }).selectOption({ label: '数量' })
  await r3.getByLabel('値', { exact: true }).fill('abc')
  const r3cls = await r3.getAttribute('class')
  await page.getByRole('button', { name: '適用', exact: true }).click()
  await page.waitForTimeout(400)
  const exp = await page.evaluate(() => window.__rows.filter((r) => r.amount !== null && r.amount >= 300000).length)
  rec('D-zenkaku-incomplete', { r1cls, r2cls, r3cls, exp, ...(await state()) })
  await page.screenshot({ path: path.join(outDir, 'D-incomplete.png') })
  // E. 空になる条件で印刷 → empty
  await page.evaluate(() => window.__grid.applyState({ filters: { advancedFilter: { join: 'and', items: [{ columnKey: 'qty', filter: { kind: 'number', raw: '99999 以上', parsed: { mode: 'comparison', operator: '>=', value: 99999 } } }] } } }))
  await page.waitForTimeout(300)
  const empty = await page.evaluate(() => window.__grid.print())
  await page.waitForTimeout(400)
  rec('E-print-empty', { empty, notice: await page.evaluate(() => document.querySelector('.ssg-root').innerText.match(/印刷[^\n]{0,40}/g)) })
  await page.screenshot({ path: path.join(outDir, 'E-print-empty.png') })
  // F. 選んだ範囲の印刷
  await page.evaluate(() => window.__grid.applyState({ filters: { advancedFilter: null } }))
  await page.waitForTimeout(300)
  await page.evaluate(() => window.__grid.selectRange({ start: { row: 2, col: 1 }, end: { row: 6, col: 4 } }))
  const sel = await page.evaluate(() => window.__grid.print({ scope: 'selection', orientation: 'landscape', summary: false }))
  await page.waitForTimeout(500)
  const selHtml = await page.evaluate(() => window.__printed.at(-1)?.html ?? '')
  fs.writeFileSync(path.join(outDir, 'print-selection.html'), selHtml)
  rec('F-print-selection', { sel, landscape: /size:\s*landscape/.test(selHtml), hasSummary: selHtml.includes('ssg-print-summary'), ths: (selHtml.match(/<th[ >]/g) || []).length, trs: (selHtml.match(/<tr[ >]/g) || []).length })
  // G. キーボードだけ: ボタンにフォーカス → Enter → Tab で回る
  await openBtn.focus()
  await page.keyboard.press('Escape')
  await openBtn.focus()
  await page.keyboard.press('Enter')
  await page.waitForTimeout(500)
  const tabs = []
  for (let i = 0; i < 8; i++) {
    tabs.push(await page.evaluate(() => { const a = document.activeElement; return `${a.tagName}:${a.getAttribute('aria-label') ?? a.textContent.trim().slice(0, 10)}` }))
    await page.keyboard.press('Tab')
  }
  rec('G-keyboard-tab-order', { tabs })
  // 「+ 条件」を Enter で押したあとのフォーカス
  await page.getByRole('button', { name: '+ 条件' }).focus()
  await page.keyboard.press('Enter')
  await page.waitForTimeout(200)
  rec('G-after-add-enter', await state())
  // ツールパネルを Esc で閉じたときのフォーカスの戻り先
  await page.keyboard.press('Escape')
  await page.waitForTimeout(300)
  rec('G-esc-close', await state())
  rec('console', { msgs })
  await browser.close()
})().catch((e) => { console.error(e); process.exit(1) })
