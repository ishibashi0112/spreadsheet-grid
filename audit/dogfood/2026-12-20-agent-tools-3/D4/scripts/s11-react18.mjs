// React 18 の点検: StrictMode の effect の二重実行で WebMCP の登録が二重にならないか・設定を変えたときの登録し直し・
//   確認が二重に出ないか・forwardRef の有無
import { open, waitHandle, call, short } from './lib.mjs'
const entry = process.argv[2] ?? ''
for (const q of ['?fakeWebmcp=1', '?fakeWebmcp=1&strict=0']) {
  const { browser, page, consoleMessages } = await open(`/${entry}${q}`)
  await waitHandle(page)
  await page.waitForTimeout(800)
  const snap = () =>
    page.evaluate(() => ({
      registered: window.__webmcp.names().length,
      log: window.__webmcp.log.reduce((acc, e) => ((acc[e.op] = (acc[e.op] ?? 0) + 1), acc), {}),
      registerResults: window.__app.registerResults.map((r) => r.ok),
      versions: window.__app.agentVersions(),
      sameAsRegistered: window.__webmcp.registered.get('items_get_view') !== undefined,
    }))
  console.log('=====', entry || '(lazy)', q)
  console.log('after mount', short(await snap()))
  console.log('early confirms', short(await page.evaluate(() => window.__app.confirms.map((c) => c.tool))), 'early calls', short(await page.evaluate(() => window.__app.earlyCalls.map((c) => c.name + ':' + c.output.ok))))
  // 設定を変える(addRows の上限)→ 新しい道具 → 登録し直し
  await page.evaluate(() => window.__app.setAddMax(20))
  await page.waitForTimeout(400)
  console.log('after addMax=20', short(await snap()))
  // 同じ中身(その場で書いたオブジェクト)では作り直さない
  await page.evaluate(() => window.__app.setDescription('商品の在庫の表'))
  await page.evaluate(() => window.__app.setLoading(true))
  await page.waitForTimeout(200)
  await page.evaluate(() => window.__app.setLoading(false))
  await page.waitForTimeout(400)
  console.log('after re-render (same options)', short(await snap()))
  await page.evaluate(() => window.__app.setDescription('商品の在庫の表(改)'))
  await page.waitForTimeout(400)
  console.log('after description change', short(await snap()))
  // 登録した道具(WebMCP 経由)を呼ぶ: 古い道具の設定ではない?
  const viaWebmcp = await page.evaluate(async () => {
    const tool = window.__webmcp.registered.get('items_add_rows')
    return { desc: tool.description.match(/Up to \d+ rows/)?.[0], res: await tool.execute({ rows: Array.from({ length: 21 }, () => ({ cells: [] })), before: null, after: null }) }
  })
  console.log('webmcp add_rows 21', short(viaWebmcp))
  // 1 回の道具の呼び出しで確認は 1 回
  const c0 = await page.evaluate(() => window.__app.confirms.length)
  await call(page, 'items_delete_rows', { rowKeys: [2] })
  console.log('confirms per call', (await page.evaluate(() => window.__app.confirms.length)) - c0)
  console.log('console', short(consoleMessages, 2000))
  await browser.close()
}