// serverSide の印刷: 詳細フィルターを掛けて、いくつかのブロックを読み込んでから / 読み込み中に
const { open, sleep, waitIdle } = require('./helpers.cjs')
const hook = require('./printhook.cjs')
const fs = require('fs')
const parseRows = (html) => {
  const tbody = html.split('<tbody>')[1]?.split('</tbody>')[0] ?? ''
  return tbody.split('</tr>').filter(Boolean).map((tr) => tr.split('</td>').filter(x => x.includes('<td')).map((td) => td.replace(/<[^>]+>/g, '').replace(/&amp;/g, '&')))
}
;(async () => {
  const { browser, page, logs } = await open({ init: hook })
  await page.evaluate(() => { window.__serverConfig.failMode = 'off' })
  await sleep(2000); await waitIdle(page)
  await page.evaluate(() => window.__grid.current.applyState({
    filters: {
      columnFilters: { rank: { kind: 'set', mode: 'exclude', values: ['C'] } },
      advancedFilter: { join: 'or', items: [
        { columnKey: 'region', filter: { kind: 'set', mode: 'include', values: ['四国'] } },
        { join: 'and', items: [ { columnKey: 'industry', filter: { kind: 'set', mode: 'include', values: ['IT'] } }, { columnKey: 'note', filter: { kind: 'text', value: '' , mode: 'notBlank' } } ] },
      ] },
    },
    sort: [{ columnKey: 'annualSales', direction: 'desc' }],
  }))
  await waitIdle(page)
  const pred = (c) => c.rank !== 'C' && (c.region === '四国' || (c.industry === 'IT' && c.note !== ''))
  const expected = await page.evaluate((src) => { const p = eval(src); return window.__customers.filter(p).length }, pred.toString())
  console.log('counts', JSON.stringify(await page.evaluate(() => window.__grid.current.getRowCounts())), 'expected', expected)
  // 少しスクロールして 3 ブロック読み込む
  for (let i = 0; i < 3; i++) { await page.mouse.move(600, 600); await page.mouse.wheel(0, 3600); await sleep(900) }
  await waitIdle(page)
  // 1) 読み込み済みのときの印刷
  let r = await page.evaluate(() => window.__grid.current.print({ title: '顧客台帳(抽出)' }))
  console.log('print1', JSON.stringify(r))
  await sleep(300)
  let html = await page.evaluate(() => window.__prints.at(-1)?.html)
  fs.writeFileSync('../shots/12-print1.html', html)
  let rows = parseRows(html)
  const summary = html.match(/<p class="ssg-print-summary">(.*?)<\/p>/)?.[1]
  console.log('summary1:', summary)
  // 行の中身を確かめる: コード → 顧客 → 条件に合うか、並びが売上の降順か
  const check = await page.evaluate(({ rows, src }) => {
    const p = eval(src)
    const bad = []; let prev = Infinity; let orderBad = 0; const seen = new Set(); let dup = 0
    for (const r of rows) {
      const id = Number(r[0].replace('C-', ''))
      const c = window.__customers[id - 1]
      if (!c || !p(c)) bad.push(r[0])
      if (seen.has(id)) dup++; seen.add(id)
      const v = c.annualSales ?? -1
      if (v > prev) orderBad++
      prev = v
      if (r[1] !== c.company) bad.push('company ' + r[0])
    }
    return { n: rows.length, bad: bad.slice(0, 5), badN: bad.length, orderBad, dup }
  }, { rows, src: pred.toString() })
  console.log('check1', JSON.stringify(check))
  // 2) 遠くへ飛んですぐ印刷(読み込み中の行が見えている間)
  await page.evaluate(() => window.__grid.current.scrollToRow(5000))
  await page.evaluate(() => { const vp = document.querySelector('.ssg-root [class*=viewport], .ssg-root [class*=scroll]'); return vp?.className })
  await sleep(100)
  const counts2 = await page.evaluate(() => window.__grid.current.getRowCounts())
  r = await page.evaluate(() => window.__grid.current.print({ title: '読み込み中' }))
  console.log('print2', JSON.stringify(r), 'counts at print', JSON.stringify(counts2))
  await sleep(300)
  html = await page.evaluate(() => window.__prints.at(-1)?.html)
  fs.writeFileSync('../shots/12-print2.html', html)
  rows = parseRows(html)
  console.log('summary2:', html.match(/<p class="ssg-print-summary">(.*?)<\/p>/)?.[1], 'rows', rows.length, 'first', rows[0]?.[0], 'last', rows.at(-1)?.[0])
  await waitIdle(page)
  r = await page.evaluate(() => window.__grid.current.print({ title: '読み込み後' }))
  await sleep(300)
  html = await page.evaluate(() => window.__prints.at(-1)?.html)
  fs.writeFileSync('../shots/12-print3.html', html)
  rows = parseRows(html)
  console.log('print3', JSON.stringify(r), 'summary3:', html.match(/<p class="ssg-print-summary">(.*?)<\/p>/)?.[1], 'rows', rows.length)
  // 並びの切れ目に印があるか: 行 300 の次が行 4900 台などになっていないか
  const gap = await page.evaluate((rows) => { const ids = rows.map(r => Number(r[0].replace('C-', ''))); return ids.length }, rows)
  console.log(logs.filter(l => !l.includes('vite') && !l.includes('DevTools')).join('\n'))
  await browser.close()
})()
