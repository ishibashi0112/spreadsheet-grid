import { open, waitHandle } from './lib.mjs'
const { browser, page } = await open('/')
await waitHandle(page)
const defs = await page.evaluate(() => window.agentTools.definitions)
for (const d of defs) {
  if (process.argv[2] && !d.name.includes(process.argv[2])) continue
  console.log('=== ' + d.name)
  console.log(d.description)
  console.log(JSON.stringify(d.inputSchema))
}
await browser.close()