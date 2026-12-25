import { open, w, done, cell } from './lib.mjs'
import fs from 'node:fs'
const pf4 = fs.readFileSync('node_modules/tailwindcss/preflight.css', 'utf8'), pf3 = fs.readFileSync('node_modules/tailwind3/src/css/preflight.css', 'utf8').replace(/theme\([^)]*\)/g, 'inherit')
const forms = `[type='text'],input:where(:not([type])),[type='email'],[type='number'],[type='date'],[type='search'],[type='time'],[multiple],textarea,select{appearance:none;background-color:#fff;border-color:#6b7280;border-width:1px;border-radius:0;padding:.5rem .75rem;font-size:1rem;line-height:1.5rem;--tw-shadow:0 0 #0000}[type='text']:focus,select:focus{outline:2px solid transparent;border-color:#2563eb;box-shadow:0 0 0 1px #2563eb}[type='checkbox'],[type='radio']{appearance:none;padding:0;display:inline-block;vertical-align:middle;height:1rem;width:1rem;border:1px solid #6b7280;background:#fff}[type='checkbox']:checked{background-color:#2563eb;border-color:transparent}`
const C = {
  'なし': '',
  'v4 preflight(layer)': `@layer base{${pf4}}`, 'v3 preflight(後から・レイヤー無し)': pf3, 'tailwind/forms v3(後から)': forms,
  '* 0 リセット': '*{margin:0;padding:0;box-sizing:border-box;border:0;outline:0;font:inherit;vertical-align:baseline}',
  'button 全体': 'button{width:100%;padding:12px 24px;margin:8px 0;border:2px solid red;border-radius:20px;background:#06f;color:#fff;font-size:18px;min-height:48px;display:block;text-transform:uppercase}',
  'input 全体': 'input,select,textarea{width:100%;height:48px;padding:12px;margin:0 0 16px;border:3px solid green;font-size:18px;display:block;min-width:200px}',
  'input[type] 全体': 'input[type="text"],input[type="number"],input[type="search"]{width:100%;height:48px;padding:12px;margin:0 0 16px;border:3px solid green;font-size:18px}input[type="checkbox"]{width:30px;height:30px;margin:10px}',
  '要素全体': 'div{line-height:2;min-width:0}span{display:inline-block;padding:2px}svg{display:block;max-width:100%;height:auto}label{display:block;margin-bottom:8px;font-weight:bold}h1,h2,h3{font-size:30px;margin:20px 0}ul{padding:30px}p{margin:1em 0}img{width:100%}',
  'body の継承': 'body{line-height:2.4;font-size:22px;letter-spacing:.15em;text-align:center;white-space:pre-wrap;word-break:break-all;text-transform:uppercase;font-style:italic;text-indent:20px;word-spacing:10px;cursor:pointer}',
}
const only = process.argv[2]
const snap = (p) => p.evaluate(() => { const o = {}; const n = {}; for (const e of document.querySelectorAll('[class*="ssg-"]')) { const c = [...e.classList].filter((x) => x.startsWith('ssg-') && !/enter|anim/.test(x))[0]; if (!c) continue; const i = (n[c] = (n[c] ?? 0) + 1); if (i > 6) continue; const r = e.getBoundingClientRect(); const s = getComputedStyle(e); o[c + '#' + i] = [Math.round(r.x), Math.round(r.y), Math.round(r.width), Math.round(r.height), s.fontSize, s.backgroundColor, s.color, s.borderTopWidth, s.textAlign] } return o })
let base
const run = async (name, css) => {
  const p = await open('basic&strict=0'); await w(p, 900); if (css) await p.addStyleTag({ content: css })
  await p.evaluate(() => { document.body.style.margin = '8px'; window.__set.aP({ pagination: true, headerFilters: true, enableRowSelection: true, cellNotes: [], onCellNotesChange: () => {}, motion: 'off', height: 420, enableAdvancedFilter: true }) }); await w(p, 700)
  const S = {}; const st = async (n, f, un) => { try { await f(); await w(p, 450); S[n] = await snap(p); if (process.env.SHOT) await p.screenshot({ path: `css-${Object.keys(C).indexOf(name)}-${n}.png` }) } catch (e) { S[n] = {}; console.log('  操作不可', name, n, e.message.slice(0, 90)) } await (un?.() ?? p.keyboard.press('Escape')).catch?.(() => {}); await w(p, 150) }
  await st('main', async () => { await cell(p, 'a1', 'name').click() })
  await st('text', async () => { await cell(p, 'a1', 'name').dblclick() })
  await st('select', async () => { await cell(p, 'a1', 'cat').dblclick() })
  await st('tags', async () => { await cell(p, 'a1', 'tags').dblclick() })
  await st('date', async () => { await cell(p, 'a1', 'date').dblclick() })
  await st('ctx', async () => { await cell(p, 'a1', 'name').click({ button: 'right' }) })
  await st('colmenu', async () => { await cell(p, 'a1', 'name').click(); await p.keyboard.press('Alt+ArrowDown') })
  if(0)await st("filter", async () => { await p.locator('[class*="filter-btn"],[class*="filter-button"]').first().click() })
  await st('find', async () => { await cell(p, 'a1', 'name').click(); await p.keyboard.press('Control+h') }, async () => { await p.keyboard.press('Escape') })
  await st('note', async () => { await cell(p, 'a1', 'name').click(); await p.keyboard.press('Shift+F2') })
  if (!css) { base = S } else for (const k of Object.keys(S)) { const d = []; for (const [e, v] of Object.entries(base[k])) { const x = S[k][e]; if (!x) { d.push([e, '無い']); continue } const dd = v.map((a, i) => (typeof a === 'number' ? Math.abs(a - x[i]) > 2 : a !== x[i]) ? ['x', 'y', 'w', 'h', 'fs', 'bg', 'col', 'bt', 'ta'][i] + ':' + a + '→' + x[i] : 0).filter(Boolean); if (dd.length) d.push([e, dd.join(' ')]) } console.log(name, '|', k, '| 差', d.length, d.slice(0, 5).map((x) => x.join(' ')).join(' / ')) }
  await p.context().close()
}
await run('なし', ''); for (const [n, c] of Object.entries(C)) if (c && (!only || n.includes(only))) await run(n, c)
await done()