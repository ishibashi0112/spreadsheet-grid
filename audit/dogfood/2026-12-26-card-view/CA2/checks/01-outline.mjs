import { run, open, sleep } from './lib.mjs'
await run('outline', async (b, r) => {
  const probe = () => {
    const root = document.querySelector('.ssg-root'); const cs = getComputedStyle(root, '::after')
    const out = [...document.querySelectorAll('.ssg-root, .ssg-root *')].filter((e) => { const c = getComputedStyle(e); return c.outlineStyle !== 'none' && parseFloat(c.outlineWidth) > 0 }).map((e) => e.className + ' ' + getComputedStyle(e).outline)
    const inp = document.querySelector('.ssg-root input'); 
    return { active: document.activeElement?.tagName + '.' + document.activeElement?.className, after: [cs.content, cs.border, cs.boxShadow, cs.position], out, attrs: root.getAttributeNames().map((n) => n + '=' + root.getAttribute(n)).join(' | ').slice(0, 900), ph: inp && getComputedStyle(inp, '::placeholder').color, col: inp && getComputedStyle(inp).color, scrollAfter: [...document.querySelectorAll('.ssg-root *')].map((e) => [e.className, getComputedStyle(e, '::after')]).filter(([, c]) => c.content !== 'none' && c.borderTopWidth !== '0px').map(([n, c]) => n + ' ' + c.border + ' ' + c.boxShadow) }
  }
  for (const view of ['cards', 'table']) { const s = await open(b, '?screen=quotes&view=' + view); console.log(view, JSON.stringify(await s.page.evaluate(probe), null, 1)); await s.shot('outline-' + view); await s.context.close() }
})