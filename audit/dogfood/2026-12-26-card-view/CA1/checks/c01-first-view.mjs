import { launch, open, devices } from './lib.mjs'
const b = await launch()
for (const [name, opt] of [['phone cards', {}], ['phone table', { query: '?mode=table' }], ['pc cards', { pc: true, query: '?mode=cards' }]]) {
  const s = await open(b, opt)
  console.log(name, await s.page.evaluate(() => {
    const r = document.querySelector('.ssg-root'); const ae = document.activeElement
    const inp = r.querySelector('input[type=search], .ssg-top-bar input, input')
    const list = [...r.querySelectorAll('*')].filter((e) => { const a = getComputedStyle(e, '::after'); return a.content !== 'none' && a.borderTopWidth !== '0px' && a.borderStyle === 'solid' }).map((e) => e.className + ' ' + getComputedStyle(e, '::after').border)
    return { active: ae?.tagName + '.' + ae?.className, focusVisible: ae?.matches(':focus-visible'), pointer: r.getAttribute('data-ssg-pointer'), after: list.slice(0, 4), ph: inp && { cls: inp.className, color: getComputedStyle(inp).color, ph: getComputedStyle(inp, '::placeholder').color, phOp: getComputedStyle(inp, '::placeholder').opacity } , outl: [...r.querySelectorAll('*'), r].filter((e)=>getComputedStyle(e).outlineStyle!=='none' && getComputedStyle(e).outlineWidth!=='0px').map((e)=>e.className).slice(0,3)}
  }))
  await s.shot('01-' + name.replace(' ', '-'))
  await s.context.close()
}
await b.close()