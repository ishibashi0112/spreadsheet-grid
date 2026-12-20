const { chromium } = require('playwright')
;(async () => {
  const browser = await chromium.launch({ args: ['--enable-features=WebMCP'] })
  const page = await browser.newPage()
  const msgs = []
  page.on('console', (m) => msgs.push(m.type() + ': ' + m.text().slice(0, 160)))
  await page.goto('http://localhost:5302/')
  await page.waitForSelector('.ssg-body-row')
  await page.waitForTimeout(500)
  const info = await page.evaluate(async () => {
    const mc = document.modelContext ?? navigator.modelContext
    if (!mc) return { modelContext: false }
    const tools = mc.getTools ? await mc.getTools() : null
    const names = tools?.map((t) => t.name)
    let exec = null
    if (mc.executeTool && tools) {
      const tool = tools.find((t) => t.name === 'bom_select_rows')
      try { exec = await mc.executeTool(tool, { action: 'set', keys: ['P2-1'] }) } catch (e) { exec = String(e) }
    }
    return { modelContext: true, names, annotations: tools?.find((t) => t.name === 'bom_revert_changes')?.annotations, exec, checked: window.__app.grid().getRowSelection() }
  })
  console.log(JSON.stringify(info, null, 1))
  console.log(msgs.filter((m) => !m.startsWith('debug')).join('\n'))
  await browser.close()
})()