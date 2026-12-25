import { launch, open, sleep, diffRows, devices } from './lib.mjs'
const b = await launch()
{ const s = await open(b, {}); await s.page.getByRole('button', { name: '明るさ' }).tap(); await sleep(300); await s.page.getByRole('button', { name: '棚の外' }).tap(); await sleep(700)
  console.log('dark placeholder', JSON.stringify(await s.page.evaluate(() => ['.mantine-Modal-content .ssg-root input', 'input[placeholder=作業者]'].map((q) => { const e = document.querySelector(q); return [getComputedStyle(e, '::placeholder').color, getComputedStyle(e).color, getComputedStyle(e).backgroundColor, getComputedStyle(e).colorScheme] }))))
  // フィル: 貼り付けの直後(コピーの点線あり)
  s.tab = 'extra'; const c0 = await s.cell(2, 'qty'); await s.longPress(c0.x, c0.y); await s.pressBar('コピー'); let c = await s.cell(4, 'qty'); await s.longPress(c.x, c.y); await s.pressBar('貼り付け'); await sleep(300)
  for (let i = 0; i < 2; i++) { const base = await s.rows(); c = await s.cell(1, 'qty'); await s.tap(c.x, c.y); await sleep(450); const f = (await s.handles()).find((x) => x.cls.includes('--fill') && !/mark/.test(x.cls)); const t = await s.cell(3, 'qty'); await s.drag({ x: f.x, y: f.y }, { x: f.x, y: t.y }, { wait: 180, steps: 12 }); await sleep(300); console.log('貼り付けの後のフィル', diffRows(base, await s.rows()).join(' ') || 'なし', await s.selection()) } }
await b.close()
