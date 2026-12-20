const { open, show } = require('./lib.cjs')
;(async () => {
  const t = await open()
  const defs = await t.page.evaluate(() => window.agentTools.definitions)
  require('fs').writeFileSync('/tmp/dogfood/D2-defs.json', JSON.stringify(defs, null, 1))
  for (const d of defs) console.log('\n##', d.name, '\n', d.description)
  await t.browser.close()
})()