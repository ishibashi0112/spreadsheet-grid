// 本物の WebMCP(Chromium の --enable-features=WebMCP)で登録と呼び出しを確かめる(StrictMode あり)
import { open, waitHandle, short } from './lib.mjs'
for (const path of ['/', '/full.html']) {
  const { browser, page, consoleMessages } = await open(path, { launch: { args: ['--enable-features=WebMCP'] } })
  await waitHandle(page)
  await page.waitForTimeout(800)
  const info = await page.evaluate(async () => {
    const mc = document.modelContext ?? navigator.modelContext
    const out = { hasModelContext: Boolean(mc), keys: mc ? Object.keys(Object.getPrototypeOf(mc)) : [], registerResults: window.__app.registerResults }
    if (mc?.getTools) {
      const tools = await mc.getTools()
      out.tools = tools.map((t) => t.name)
      const byName = Object.fromEntries(tools.map((t) => [t.name, t]))
      window.__app.setConfirmMode('yes')
      for (const [name, input] of [
        ['items_set_notes', { notes: [{ rowKey: 6, column: 'name', text: 'WebMCP から' }] }],
        ['items_add_rows', { rows: [{ cells: [{ column: 'name', value: 'WebMCP の行' }] }], before: null, after: null }],
        ['items_delete_rows', { rowKeys: [6] }],
      ]) {
        try {
          const res = await mc.executeTool(byName[name], input)
          out[name] = JSON.stringify(res).slice(0, 500)
        } catch (error) {
          out[name + 'Error'] = String(error)
        }
      }
      out.notes = window.grid.getCellNotes().filter((n) => n.rowKey === 6)
      out.confirms = window.__app.confirms.length
      out.rowCount = window.__app.rows().length
    }
    return out
  })
  console.log(path, short(info, 2500))
  console.log('console', short(consoleMessages))
  await browser.close()
}