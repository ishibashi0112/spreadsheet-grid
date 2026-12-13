// serverSide: 取り直し(refresh / 並べ替え / 絞り込み)の間の編集中の行
const { open, waitRows, sleep, cellLocator, cellText, logs, clearLogs, strip, active } = require('./lib.cjs')
const dump = async (page, label) => {
  const L = await logs(page, 'server')
  console.log(`--- ${label}`)
  for (const e of L) console.log(' ', e.seq, e.type, JSON.stringify(e.data).slice(0, 220))
}
const notice = (page) => page.evaluate(() => [...document.querySelectorAll('[class*="notice"], [role="status"], [role="alert"]')].map((n) => `${n.className}: ${n.textContent}`).filter((t) => t.trim().length > 10).join(' | '))

async function startEdit(page, rowIndex, col, text) {
  await (await cellLocator(page, rowIndex, col)).dblclick()
  await page.keyboard.press('Control+A')
  await page.keyboard.type(text, { delay: 10 })
}

const scenarios = {
  async refreshApi(page) {
    await startEdit(page, 3, 'name', '株式会社リフレッシュ中')
    await page.keyboard.press('Tab')
    await page.evaluate(() => window.__server.grid.current.refreshServerSide())
    await sleep(100)
    console.log('just after refresh: strip', JSON.stringify(await strip(page)), 'cell', await cellText(page, 3, 'name'), 'active', await active(page))
    await page.screenshot({ path: `/tmp/dogfood-rh/RH4/shots/t3-${page.__mode}-refreshApi-mid.png` })
    await sleep(1200)
    console.log('after refresh: strip', JSON.stringify(await strip(page)), 'cell', await cellText(page, 3, 'name'), 'active', await active(page), 'notice', await notice(page))
    await page.screenshot({ path: `/tmp/dogfood-rh/RH4/shots/t3-${page.__mode}-refreshApi-after.png` })
    await page.keyboard.press('Enter')
    await sleep(1200)
  },
  async refreshButton(page) {
    await startEdit(page, 3, 'name', '株式会社ボタンで再読込')
    await page.click('[data-testid="refresh"]')
    await sleep(100)
    console.log('just after click: strip', JSON.stringify(await strip(page)), 'cell', await cellText(page, 3, 'name'), 'active', await active(page))
    await sleep(1500)
    console.log('after: strip', JSON.stringify(await strip(page)), 'cell', await cellText(page, 3, 'name'), 'active', await active(page), 'notice', await notice(page))
    console.log('db row4 name:', await page.evaluate(() => window.__srv.getDbRow(4).name))
  },
  async sortHeader(page) {
    await startEdit(page, 3, 'name', '株式会社並べ替え中')
    // 見出しのクリックで並べ替え
    await page.click('.ssg-header-cell[data-ssg-col-key="balance"], [role="columnheader"]:has-text("売掛残高")')
    await sleep(100)
    console.log('just after sort click: strip', JSON.stringify(await strip(page)), 'active', await active(page))
    await sleep(1500)
    console.log('after: strip', JSON.stringify(await strip(page)), 'notice', await notice(page), 'row3', await cellText(page, 3, 'name'))
    console.log('db row4 name:', await page.evaluate(() => window.__srv.getDbRow(4).name))
  },
  async sortApiWhileEditing(page) {
    await startEdit(page, 3, 'name', '株式会社API並べ替え')
    await page.keyboard.press('Tab')
    await page.evaluate(() => window.__server.grid.current.applyState({ sort: [{ columnKey: 'balance', direction: 'desc' }] }))
    await sleep(100)
    console.log('just after: strip', JSON.stringify(await strip(page)), 'active', await active(page))
    await page.screenshot({ path: `/tmp/dogfood-rh/RH4/shots/t3-${page.__mode}-sortApi-mid.png` })
    await sleep(1500)
    console.log('after: strip', JSON.stringify(await strip(page)), 'notice', await notice(page), 'active', await active(page))
    await page.screenshot({ path: `/tmp/dogfood-rh/RH4/shots/t3-${page.__mode}-sortApi-after.png` })
    await page.keyboard.type('X')
    await page.keyboard.press('Enter')
    await sleep(1200)
  },
  async globalFilter(page) {
    await startEdit(page, 3, 'name', '株式会社絞り込み中')
    await page.click('input[placeholder="グローバルフィルター"]')
    await page.keyboard.type('東京都', { delay: 20 })
    await sleep(1800)
    console.log('after filter: strip', JSON.stringify(await strip(page)), 'notice', await notice(page), 'active', await active(page))
    console.log('db row4 name:', await page.evaluate(() => window.__srv.getDbRow(4).name))
  },
}

;(async () => {
  const which = process.argv[2]
  for (const mode of ['skeleton', 'keep']) {
    for (const [name, fn] of Object.entries(scenarios)) {
      if (which && which !== name) continue
      const { browser, page, consoleMsgs } = await open(`fail=0&delay=600&refetch=${mode}`)
      page.__mode = mode
      await waitRows(page)
      await sleep(300)
      console.log(`===== ${mode} / ${name}`)
      try {
        await fn(page)
      } catch (e) {
        console.log('ERROR', e.message)
      }
      await dump(page, 'log')
      const errs = consoleMsgs.filter((m) => !m.includes('vite') && !m.includes('DevTools'))
      if (errs.length) console.log('console:', errs.join('\n'))
      await browser.close()
    }
  }
})()
