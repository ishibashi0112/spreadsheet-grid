import { open, done, w, ck, cell, ev, clr } from './lib.mjs'
const info = (p) => p.evaluate(() => ({ act: document.activeElement.className.toString().slice(0, 50) || document.activeElement.tagName, pop: [...document.querySelectorAll('.ssg-menu-panel,.ssg-find-bar,.ssg-cell-editor,.ssg-filter-popover,.ssg-tool-panel,.ssg-select-editor-popover,[role=dialog],[role=listbox]')].map((e) => { const r = e.getBoundingClientRect(); return [e.className.slice(0, 40), r.x | 0, r.y | 0, r.width | 0, getComputedStyle(e).visibility] }) }))
const openers = {
  colmenu: async (p) => { await cell(p, 'a2', 'name').click(); await p.keyboard.press('Alt+ArrowDown') },
  ctx: async (p) => { await cell(p, 'a2', 'name').click({ button: 'right' }) },
  ctxkey: async (p) => { await cell(p, 'a2', 'name').click(); await p.keyboard.press('Shift+F10') },
  filter: async (p) => { await cell(p, 'a2', 'name').click(); await p.keyboard.press('Alt+ArrowDown'); await w(p); await p.getByText('フィルター…').first().click() },
  tool: async (p) => { await cell(p, 'a2', 'name').click(); await p.keyboard.press('Alt+ArrowDown'); await w(p); await p.getByText('列の表示').first().click() },
  select: async (p) => { await cell(p, 'a2', 'cat').dblclick() },
  multi: async (p) => { await cell(p, 'a2', 'tags').dblclick() },
  date: async (p) => { await cell(p, 'a2', 'date').dblclick() },
}
for (const kind of (process.argv[2] ?? 'activity,hide,suspense,cvh').split(',')) for (const [k, f] of Object.entries(openers)) for (const how of ['esc', 'out']) {
  const p = await open(kind + '&strict=0'); await w(p, 700); await f(p); await w(p, 300); const b = await info(p)
  await p.evaluate((k) => k === 'suspense' ? window.__suspend() : window.__on(false), kind); await w(p, 300); const m = await info(p); await p.evaluate((k) => k === 'suspense' ? window.__resume() : window.__on(true), kind); await w(p, 400); const a = await info(p)
  if (how === 'esc') await p.keyboard.press('Escape'); else await p.mouse.click(1250, 850); await w(p, 300); const c = await info(p)
  console.log(kind, k, how, '\n   前', JSON.stringify(b), '\n   間', JSON.stringify(m), '\n   後', JSON.stringify(a), '\n   閉', JSON.stringify(c), p.errs.length ? p.errs : '')
  await p.context().close()
}
await done()