import { run, open, BASE, launch, devices } from './lib.mjs'
await run('03', async (b) => {
  const { defaultBrowserType, ...dev } = devices['iPhone 13']
  const c = await b.newContext(dev); const p = await c.newPage()
  p.on('console', (m) => console.log(m.text().slice(0, 1500)))
  await p.addInitScript(() => { const f = HTMLElement.prototype.focus; HTMLElement.prototype.focus = function (...a) { console.log('FOCUS', this.className, new Error().stack.split('\n').slice(1, 9).join('\n')); return f.apply(this, a) } })
  await p.goto(BASE + '?screen=quotes&view=cards&nostrict'); await p.waitForTimeout(2000)
})