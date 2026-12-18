import { open, sleep, interesting, appLog } from './lib.mjs'
const { browser, page, consoleMessages } = await open()
const t0 = Date.now()
// 骨組みの観察
const phases = []
for (let i = 0; i < 40; i++) {
  const s = await page.evaluate(() => {
    const q = (id) => {
      const box = document.querySelector(`[data-testid=${id}]`)
      const root = box?.querySelector('.ssg-root')
      return {
        root: !!root,
        inert: !!box?.querySelector('[inert]'),
        cells: root?.querySelectorAll('[role=gridcell]').length ?? 0,
        loadingCls: root?.className.match(/ssg-root--\S+/g)?.join(' ') ?? '',
        ref: id === 't1' ? !!window.__app?.t1() : !!window.__app?.t2(),
      }
    }
    return { t1: q('t1'), t2: q('t2') }
  })
  phases.push({ ms: Date.now() - t0, ...s })
  await sleep(100)
}
const compact = []
let prev = ''
for (const p of phases) { const k = JSON.stringify({ t1: p.t1, t2: p.t2 }); if (k !== prev) { compact.push(p); prev = k } }
console.log(JSON.stringify(compact, null, 1))
await page.screenshot({ path: '/tmp/dogfood-lazy/shots/smoke.png' })
const dom = await page.evaluate(() => {
  const row = document.querySelector('[data-testid=t2] [role=row][aria-rowindex="2"]')
  return row?.outerHTML.slice(0, 1500)
})
console.log(dom)
console.log((await appLog(page)).join('\n'))
console.log(JSON.stringify(interesting(consoleMessages), null, 1))
await browser.close()
