import { open, sleep, interesting, appLog, waitForGrid, step, cell } from './lib.mjs'
const mode = process.argv[2] ?? 'standard'
const initial = process.argv[3] === 'initial'
const { browser, page, consoleMessages } = await open()
await waitForGrid(page, 't2')
if (initial) {
  // 最初から付けた表と比べる: いったん外し、設定してから出す
  await page.evaluate((m) => { window.__app.setT2({ mounted: false }) }, mode); await sleep(300)
  await page.evaluate((m) => { window.__app.setT2({ mounted: true, contextMenu: m }) }, mode)
  await sleep(1500)
} else {
  await page.evaluate((m) => window.__app.setT2({ contextMenu: m }), mode)
  await sleep(1500)
}
await waitForGrid(page, 't2')
step.name = 'rightclick'
await (await cell(page, 't2', 3, 'name')).click({ button: 'right' })
await sleep(800)
const dump = await page.evaluate(() => {
  const panels = [...document.querySelectorAll('.ssg-menu-panel, [role=menu]')]
  return panels.map((p) => ({ cls: p.className, role: p.getAttribute('role'), text: p.textContent.slice(0, 300), items: [...p.querySelectorAll('[role]')].map((x) => x.getAttribute('role') + ':' + x.textContent.trim().slice(0, 30)).slice(0, 30) }))
})
console.log(mode, initial ? 'initial' : 'added', JSON.stringify(dump, null, 1))
await page.screenshot({ path: `/tmp/dogfood-lazy/shots/menu-${mode}-${initial ? 'initial' : 'added'}.png` })
console.log(JSON.stringify(interesting(consoleMessages).map((m) => ({ step: m.step, text: m.text.slice(0, 300) }))))
await browser.close()
