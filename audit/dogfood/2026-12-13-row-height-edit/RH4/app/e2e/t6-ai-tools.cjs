// serverSide: AI の道具(set_cells)と setCellValues を、編集中の行・ほかの行・validateRow に掛かる値へ
const { open, waitRows, sleep, cellLocator, cellText, logs, clearLogs, strip, active } = require('./lib.cjs')
const dump = async (page, label) => {
  const L = await logs(page, 'server')
  console.log(`--- ${label}`)
  for (const e of L) {
    if (e.type === 'toolCall') console.log(' ', e.seq, e.type, e.data.name, JSON.stringify(e.data.output).slice(0, 600))
    else console.log(' ', e.seq, e.type, JSON.stringify(e.data).slice(0, 300))
  }
}
const exec = (page, name, input) => page.evaluate(({ name, input }) => window.__server.tools.execute(name, input), { name, input })
;(async () => {
  const { browser, page, consoleMsgs } = await open('fail=0&delay=400')
  await waitRows(page)
  await sleep(300)
  // 準備: 読む
  const read = await exec(page, 'customers_read_rows', { start: 0, count: 8, columns: ['code', 'name', 'rank', 'creditLimit', 'balance', 'email', 'owner'] })
  console.log('read_rows:', JSON.stringify(read).slice(0, 900))
  // 1. 行 4 を編集中にしておく
  await (await cellLocator(page, 3, 'name')).dblclick()
  await page.keyboard.press('Control+A')
  await page.keyboard.type('株式会社編集中', { delay: 10 })
  await clearLogs(page)
  const r1 = await exec(page, 'customers_set_cells', { edits: [
    { rowKey: 4, column: 'owner', value: '鈴木 一郎' },
    { rowKey: 5, column: 'owner', value: '鈴木 一郎' },
  ] })
  console.log('1 set_cells (editing row 4 + row 5):', JSON.stringify(r1))
  await sleep(600)
  console.log('  row4 owner cell', await cellText(page, 3, 'owner'), 'row4 name', await cellText(page, 3, 'name'), 'row5 owner', await cellText(page, 4, 'owner'))
  console.log('  strip', JSON.stringify(await strip(page)), 'active', await active(page))
  console.log('  db4', await page.evaluate(() => window.__srv.getDbRow(4).owner), 'db5', await page.evaluate(() => window.__srv.getDbRow(5).owner))
  await dump(page, '1')
  await clearLogs(page)
  // 2. validateRow に掛かる値(ほかの行)
  const r2 = await exec(page, 'customers_set_cells', { edits: [
    { rowKey: 6, column: 'email', value: 'not-an-email' },
    { rowKey: 7, column: 'balance', value: 99999999 },
    { rowKey: 8, column: 'name', value: '' },
    { rowKey: 9, column: 'email', value: 'ok9@example.jp' },
  ] })
  console.log('2 set_cells invalid:', JSON.stringify(r2))
  await sleep(800)
  await dump(page, '2')
  console.log('  notice', await page.evaluate(() => [...document.querySelectorAll('.ssg-grid-notice')].map((n) => n.textContent).join('|')))
  await page.screenshot({ path: '/tmp/dogfood-rh/RH4/shots/t6-invalid.png' })
  await clearLogs(page)
  // 3. 編集中の行へ validateRow に掛かる値
  const r3 = await exec(page, 'customers_set_cells', { edits: [{ rowKey: 4, column: 'email', value: 'bad' }] })
  console.log('3 set_cells invalid on editing row:', JSON.stringify(r3))
  await sleep(300)
  console.log('  row4 email cell', await cellText(page, 3, 'email'), 'strip', JSON.stringify(await strip(page)))
  // 4. dryRun(ハンドル)
  const r4 = await page.evaluate(() => window.__server.grid.current.setCellValues([{ rowKey: 4, columnKey: 'kana', value: 'ドライラン' }, { rowKey: 10, columnKey: 'kana', value: 'ドライラン' }], { dryRun: true }))
  console.log('4 dryRun:', JSON.stringify(r4))
  await sleep(300)
  await dump(page, '3-4')
  await clearLogs(page)
  // 5. Esc で取り消すと AI の書いた下書きも消えるか
  console.log('5 before esc: row4 owner', await cellText(page, 3, 'owner'), 'active', await active(page))
  await page.keyboard.press('Escape')
  await sleep(300)
  console.log('5 after esc: row4 owner', await cellText(page, 3, 'owner'), 'name', await cellText(page, 3, 'name'), 'strip', JSON.stringify(await strip(page)))
  await dump(page, '5')
  await clearLogs(page)
  // 6. 編集中の行へ書いて保存(Enter)→ updateRows 1 回
  await (await cellLocator(page, 10, 'kana')).dblclick()
  await page.keyboard.press('Control+A')
  await page.keyboard.type('ホゾンマエ', { delay: 10 })
  const r6 = await page.evaluate(() => window.__server.grid.current.setCellValues([{ rowKey: 11, columnKey: 'prefecture', value: '沖縄県' }]))
  console.log('6 setCellValues on editing:', JSON.stringify(r6), 'saved type', typeof r6.saved)
  await sleep(600)
  await dump(page, '6 before Enter')
  await page.keyboard.press('Enter')
  await sleep(800)
  await dump(page, '6 after Enter')
  console.log('  db11', JSON.stringify(await page.evaluate(() => { const r = window.__srv.getDbRow(11); return [r.kana, r.prefecture] })))
  // 7. 保存の失敗(ほかの行に set_cells)
  await clearLogs(page)
  await page.evaluate(() => { window.__srv.failNextSave = 1 })
  const r7 = await exec(page, 'customers_set_cells', { edits: [{ rowKey: 13, column: 'owner', value: '伊藤 由美' }] })
  console.log('7 set_cells save fail:', JSON.stringify(r7))
  await sleep(300)
  console.log(consoleMsgs.filter((m) => !m.includes('vite') && !m.includes('DevTools')).join('\n'))
  await browser.close()
})()
