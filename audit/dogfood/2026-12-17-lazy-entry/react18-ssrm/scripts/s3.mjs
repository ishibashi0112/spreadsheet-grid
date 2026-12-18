// 編集中に機能を足す(エディタと打ちかけの値が残るか)/ フックの機能を付け外しして順番の警告が出ないか
import { open, sleep, interesting, appLog, waitForGrid, step, markRoot, rootSame, cell } from './lib.mjs'

const DELAY = Number(process.argv[2] ?? 2500)
const { browser, page, consoleMessages } = await open({
  routes: async (p) => {
    await p.route(/\/(pagination|fillHandle|rowDrag|contextMenu|standardContextMenu|rowEdit|newRow)-[A-Za-z0-9_-]+\.js/, async (route) => {
      await sleep(DELAY)
      await route.continue()
    })
  },
})
const out = { entry: null }
try {
  await waitForGrid(page, 't2')
  out.entry = await page.evaluate(() => window.__app.entry)
  const editorVal = () => page.evaluate(() => document.querySelector('[data-testid=t2] .ssg-cell-editor-input')?.value ?? null)

  // A. エディタを開いて打ちかけ → fillHandle を足す(フック機能) → 待つ → 値が残り、Enter で書けるか
  step.name = 'A'
  await (await cell(page, 't2', 1, 'name')).click()
  await page.keyboard.type('HALF')
  await markRoot(page, 't2')
  await page.evaluate(() => window.__app.setT2({ fillHandle: true }))
  await sleep(500)
  out.A_duringEditor = await editorVal()
  await page.keyboard.type('-MORE')
  await sleep(200)
  out.A_duringEditorAfterTyping = await editorVal()
  await sleep(DELAY + 800)
  out.A_afterLoadEditor = await editorVal()
  out.A_rootSame = (await rootSame(page, 't2')).same
  await page.keyboard.press('Enter')
  await sleep(300)
  out.A_committed = await page.evaluate(() => window.__app.rows2()[1].name)

  // B. エディタを開いたまま pagination(フックでない機能)を足す
  step.name = 'B'
  await (await cell(page, 't2', 2, 'memo')).click()
  await page.keyboard.type('memo-b')
  await page.evaluate(() => window.__app.setT2({ pagination: true }))
  await sleep(500)
  out.B_during = await editorVal()
  // 読み込み中に Enter で確定(loading と同じく、開いていたエディタは確定すると書く?)
  await page.keyboard.press('Enter')
  await sleep(300)
  out.B_committedDuringLoad = await page.evaluate(() => window.__app.rows2()[2].memo)
  out.B_editorAfterEnter = await editorVal()
  await sleep(DELAY + 800)
  out.B_after = await page.evaluate(() => window.__app.rows2()[2].memo)
  out.B_rootSame = (await rootSame(page, 't2')).same

  // C. 読み込み中にキー操作(矢印・Delete・貼り付け)をしてみる
  step.name = 'C'
  await (await cell(page, 't2', 3, 'qty')).click()
  await page.evaluate(() => window.__app.setT2({ rowDrag: true }))
  await sleep(400)
  await page.keyboard.press('ArrowDown')
  await sleep(100)
  out.C_activeAfterArrow = await page.evaluate(() => window.__app.t2().getActiveCell())
  await page.keyboard.press('Delete')
  await sleep(200)
  out.C_deleteDuringLoad = await page.evaluate(() => window.__app.rows2()[4].qty)
  await sleep(DELAY + 800)
  out.C_after = await page.evaluate(() => window.__app.rows2()[4].qty)

  // D. フックの機能を付け外しする(読み込み後)
  step.name = 'D'
  const toggles = [
    { fillHandle: false },
    { rowDrag: false },
    { contextMenu: 'standard' },
    { fillHandle: true },
    { contextMenu: 'off' },
    { rowDrag: true, fillHandle: false },
    { contextMenu: 'custom', fillHandle: true },
    { contextMenu: 'off', rowDrag: false, fillHandle: false },
    { rowEdit: true, newRow: true },
    { rowEdit: false, newRow: false, pagination: false },
  ]
  for (const t of toggles) {
    await page.evaluate((t) => window.__app.setT2(t), t)
    await sleep(DELAY + 600)
  }
  out.D_rootSame = (await rootSame(page, 't2')).same
  await page.keyboard.press('Control+z')
  await sleep(300)
  out.D_undoAfterToggles = await page.evaluate(() => [window.__app.rows2()[1].name, window.__app.rows2()[2].memo])
} catch (error) {
  out.error = String(error).slice(0, 500)
}
out.console = interesting(consoleMessages).map((m) => ({ step: m.step, type: m.type, text: m.text.slice(0, 260) }))
console.log(JSON.stringify(out, null, 1))
await browser.close()