// 最小の構成での再現(min.html)
const { chromium } = require('playwright')
const BASE = process.env.BASE || 'http://127.0.0.1:5804/'
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
async function open(q) {
  const browser = await chromium.launch()
  const page = await browser.newPage({ viewport: { width: 1000, height: 700 } })
  const msgs = []
  page.on('console', (m) => { if (!/vite|DevTools/.test(m.text())) msgs.push(`[${m.type()}] ${m.text()}`) })
  page.on('pageerror', (e) => msgs.push('[pageerror] ' + e.message))
  await page.goto(BASE + 'min.html?' + q)
  return { browser, page, msgs }
}
const cell = (page, i, k) => page.locator(`.ssg-body-row[data-row-index="${i}"] [data-ssg-col-key="${k}"]`).first()
const text = (page, i, k) => page.evaluate(({ i, k }) => { for (const r of document.querySelectorAll(`.ssg-body-row[data-row-index="${i}"]`)) { const c = r.querySelector(`[data-ssg-col-key="${k}"]`); if (c) return c.textContent } return null }, { i, k })
const ev = (page) => page.evaluate(() => window.__min.events.map((e) => e.type + (e.data?.reason ? ':' + e.data.reason : '')))
const strip = (page) => page.evaluate(() => document.querySelector('.ssg-row-edit-strip')?.textContent ?? null)
const notice = (page) => page.evaluate(() => [...document.querySelectorAll('.ssg-grid-notice')].map((n) => n.textContent))
const ready = (page) => page.waitForFunction(() => [...document.querySelectorAll('.ssg-body-row[data-row-index="0"]')].some((r) => r.textContent.includes('名前1')))
async function editRow0(page) {
  await cell(page, 0, 'name').dblclick()
  await page.keyboard.press('Control+A'); await page.keyboard.type('新しい名前')
  await page.keyboard.press('Tab')
  await page.keyboard.press('Control+A'); await page.keyboard.type('new@example.jp')
}
;(async () => {
  const which = process.argv[2] || 'all'
  if (which === 'all' || which === 'A') {
    // A. 保存が失敗する serverSide
    const { browser, page, msgs } = await open('case=server&fail=1')
    await ready(page)
    await editRow0(page)
    await page.keyboard.press('Enter')
    await sleep(100)
    console.log('A +100ms events', JSON.stringify(await ev(page)), 'strip', await strip(page), 'cell', await text(page, 0, 'name'), await text(page, 0, 'email'))
    await sleep(800)
    console.log('A +900ms events', JSON.stringify(await ev(page)), 'strip', await strip(page), 'cell', await text(page, 0, 'name'), await text(page, 0, 'email'))
    console.log('A bar', await page.evaluate(() => document.querySelector('.ssg-root')?.innerText.match(/保存[^\n]*/g)))
    console.log('A writeError', JSON.stringify(await page.evaluate(() => window.__min.events.filter((e) => e.type === 'writeError'))))
    console.log('A console', msgs.join('\n'))
    await browser.close()
  }
  for (const refetch of ['skeleton', 'keep']) {
    if (!(which === 'all' || which === 'B')) break
    // B. 表の外のボタンで refreshServerSide()
    const { browser, page, msgs } = await open('case=server&refetch=' + refetch)
    await ready(page)
    await editRow0(page)
    await page.click('[data-testid="refresh"]')
    await sleep(1200)
    console.log(`B ${refetch}: events`, JSON.stringify(await ev(page)), 'strip', await strip(page), 'notice', JSON.stringify(await notice(page)), 'cell', await text(page, 0, 'name'))
    if (refetch === 'keep') {
      await page.keyboard.press('Enter'); await sleep(900)
      console.log(`B ${refetch}: Enter again`, JSON.stringify(await ev(page)), 'strip', await strip(page), 'cell', await text(page, 0, 'name'))
    }
    console.log('console', msgs.join('\n'))
    await browser.close()
  }
  for (const q of ['refetch=skeleton&edit=row', 'refetch=keep&edit=row', 'refetch=skeleton&edit=cell']) {
    if (!(which === 'all' || which === 'C')) break
    // C. ページ送りのボタン
    const { browser, page, msgs } = await open('case=server&pagination=1&' + q)
    await ready(page)
    if (q.includes('cell')) { await cell(page, 0, 'name').dblclick(); await page.keyboard.press('Control+A'); await page.keyboard.type('新しい名前') } else await editRow0(page)
    await page.click('.ssg-pager-button[aria-label="次のページ"]')
    await sleep(1200)
    console.log(`C ${q}: events`, JSON.stringify(await ev(page)), 'strip', await strip(page), 'notice', JSON.stringify(await notice(page)))
    // 列見出しを押した場合(並べ替え)との比較は ServerLedger で確認済み
    console.log('console', msgs.join('\n'))
    await browser.close()
  }
  if (which === 'all' || which === 'D') {
    // D. 編集中の行へ setCellValues(serverSide)
    const { browser, page, msgs } = await open('case=server')
    await ready(page)
    await cell(page, 0, 'name').dblclick()
    const r = await page.evaluate(async () => {
      const res = window.__grid.current.setCellValues([{ rowKey: 1, columnKey: 'email', value: 'ai@example.jp' }])
      const t0 = performance.now()
      const saved = res.saved ? await res.saved : 'none'
      return { written: res.written, skipped: res.skipped, marked: res.marked, saved, ms: Math.round(performance.now() - t0) }
    })
    console.log('D result', JSON.stringify(r), 'events', JSON.stringify(await ev(page)), 'strip', await strip(page), 'email cell', await text(page, 0, 'email'))
    // 空の名前(検査で止まる値)も編集中の行へ
    const r2 = await page.evaluate(async () => { const res = window.__grid.current.setCellValues([{ rowKey: 1, columnKey: 'name', value: '' }]); return { written: res.written, skipped: res.skipped } })
    console.log('D invalid into editing row', JSON.stringify(r2), 'strip', await strip(page))
    await page.keyboard.press('Escape'); await sleep(300)
    console.log('D after Esc events', JSON.stringify(await ev(page)), 'email cell', await text(page, 0, 'email'))
    // 編集していない行へは
    const r3 = await page.evaluate(async () => { const res = window.__grid.current.setCellValues([{ rowKey: 2, columnKey: 'name', value: '' }]); return { written: res.written, skipped: res.skipped } })
    console.log('D invalid into other row', JSON.stringify(r3), 'notice', JSON.stringify(await notice(page)))
    console.log('console', msgs.join('\n'))
    await browser.close()
  }
  for (const v of ['1', '0']) {
    if (!(which === 'all' || which === 'E')) break
    // E. すべて置換・次を置換 と validateRow(clientSide・セル単位)
    const { browser, page, msgs } = await open('case=client' + (v === '0' ? '&validate=0' : ''))
    await ready(page)
    await cell(page, 0, 'id').click()
    await page.evaluate(() => window.__grid.current.openFind({ query: '名前', replace: true }))
    await sleep(400)
    const r = await page.evaluate(async () => await window.__grid.current.replaceAll(''))
    await sleep(300)
    console.log(`E validate=${v} replaceAll`, JSON.stringify(r), 'events', JSON.stringify(await page.evaluate(() => window.__min.events)), 'bar', JSON.stringify(await page.evaluate(() => document.querySelector('.ssg-find-bar, [role="search"]')?.innerText)), 'notice', JSON.stringify(await notice(page)))
    console.log('names', JSON.stringify(await page.evaluate(() => [0, 1, 2, 3, 4].map((i) => document.querySelector(`.ssg-body-row[data-row-index="${i}"] [data-ssg-col-key="name"]`)?.textContent))))
    if (v === '1') {
      // 次を置換で止まる行
      await page.evaluate(() => window.__min.events.length = 0)
      await page.evaluate(() => window.__grid.current.openFind({ query: '名前', replace: true }))
      await sleep(400)
      const n = await page.evaluate(() => window.__grid.current.replaceNext(''))
      await sleep(300)
      console.log('E replaceNext', JSON.stringify(n), 'events', JSON.stringify(await page.evaluate(() => window.__min.events)), 'bar', JSON.stringify(await page.evaluate(() => document.querySelector('.ssg-find-bar, [role="search"]')?.innerText)), 'notice', JSON.stringify(await notice(page)))
      await page.screenshot({ path: '/tmp/dogfood-rh/RH4/shots/m1-replace-next.png' })
    }
    console.log('console', msgs.join('\n'))
    await browser.close()
  }
})()
