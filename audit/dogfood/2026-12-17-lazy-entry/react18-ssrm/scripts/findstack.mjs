import { open, sleep, waitForGrid, step } from './lib.mjs'
const which = process.argv[2] ?? 't2'
const { browser, page, consoleMessages } = await open({
  routes: async (p) => {
    await p.addInitScript(() => {
      Error.stackTraceLimit = 60; const orig = console.error
      console.error = function (...args) {
        if (typeof args[0] === 'string' && args[0].includes('Cannot update a component')) {
          orig.call(console, 'JSSTACK ' + new Error().stack.split('\n').slice(1, 40).join('\n'))
        }
        return orig.apply(console, args)
      }
    })
  },
})
await page.goto('http://localhost:4304/?not1')
await waitForGrid(page, 't2')
await sleep(500)
await page.evaluate((w) => (w === 't2' ? window.__app.setT2({ find: true }) : null), which)
await sleep(2000)
for (const m of consoleMessages) if (m.text.startsWith('JSSTACK')) console.log(m.text.replace(/http:\/\/localhost:4304\/node_modules\/.vite\/deps\//g, '').slice(0, 4000))
await browser.close()
