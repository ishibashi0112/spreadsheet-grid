// 共通の道具: 本物のタッチ(CDP)・値の比べ・スクリーンショット
import { createRequire } from 'node:module'
const require = createRequire('/usr/lib/node_modules/')
let pw
try { pw = require('playwright') } catch { pw = createRequire(process.env.NODE_PATH ? process.env.NODE_PATH + '/' : import.meta.url)('playwright') }
export const { chromium, devices } = pw
export const PROD = 'http://127.0.0.1:7130/'
export const DEV = 'http://127.0.0.1:7131/'
export const BASE = process.env.MODE === 'dev' ? DEV : PROD
export const SHOTS = '/tmp/dog210/TA3/shots/'
export const TAG = process.env.MODE === 'dev' ? 'dev' : 'prod'
let ok = 0, ng = 0
export const check = (name, cond, extra = '') => {
  if (cond) ok++
  else ng++
  console.log(`${cond ? '  ok ' : '  NG '} ${name}${cond && !process.env.V ? '' : ' :: ' + (typeof extra === 'string' ? extra : JSON.stringify(extra))}`)
}
export const done = async (b) => { console.log(`== ${TAG} ok ${ok} / NG ${ng}`); await b.close(); process.exit(0) }
export const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
let browser
export const launch = async () => (browser = await chromium.launch())
export const open = async (query = '', { device = 'iPhone 13', viewport, dark = false, extra = {}, base = BASE, wait = true } = {}) => {
  const dev = { ...devices[device] }; delete dev.defaultBrowserType
  const ctx = await browser.newContext({ ...dev, ...(viewport ? { viewport } : {}), colorScheme: dark ? 'dark' : 'light', locale: 'ja-JP', permissions: ['clipboard-read', 'clipboard-write'], ...extra })
  const page = await ctx.newPage()
  page.msgs = []
  page.on('console', (m) => { if (['warning', 'error'].includes(m.type())) page.msgs.push(`${m.type()}: ${m.text().slice(0, 600)}`) })
  page.on('pageerror', (e) => page.msgs.push('pageerror: ' + e.message.slice(0, 600)))
  await page.goto(base + '?' + query)
  if (wait) { await page.waitForSelector('.ssg-body-cell'); await page.waitForSelector('.ssg-root--touch', { timeout: 5000 }).catch(() => {}); await sleep(700) }
  const cdp = await ctx.newCDPSession(page)
  const send = (type, pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts })
  const f = {
    send, down: (p) => send('touchStart', [p]), move: (p) => send('touchMove', [p]), up: () => send('touchEnd', []), cancel: () => send('touchCancel', []),
    tap: async (p) => { await f.down(p); await sleep(40); await f.up(); await sleep(140) },
    dtap: async (p) => { for (let i = 0; i < 2; i++) { await f.down(p); await sleep(15); await f.up(); await sleep(30) } await sleep(250) },
    press: async (p, ms = 600) => { await f.down(p); await sleep(ms); await f.up(); await sleep(300) },
    drag: async (a, b, { hold = 0, steps = 10, dt = 16, keep = false, dwell = 0 } = {}) => {
      await f.down(a); if (hold) await sleep(hold)
      for (let i = 1; i <= steps; i++) { await f.move({ x: a.x + ((b.x - a.x) * i) / steps, y: a.y + ((b.y - a.y) * i) / steps }); await sleep(dt) }
      if (dwell) await sleep(dwell)
      if (!keep) { await f.up(); await sleep(250) }
    },
  }
  return { ctx, page, f, cdp }
}
// 画面の中のセル(行キー・列キー)
export const cellAt = (page, rowKey, colKey, root = '') => page.evaluate(([r, c, root]) => {
  const cells = [...document.querySelectorAll(`${root} .ssg-body-cell[data-ssg-col-key="${c}"]`)].filter((e) => e.closest('[data-row-key]')?.getAttribute('data-row-key') === String(r) || e.getAttribute('data-row-key') === String(r))
  const e = cells[0]; if (!e) return null
  const b = e.getBoundingClientRect(); const v = e.closest('.ssg-scroll-container').getBoundingClientRect(); const x = b.x + b.width / 2, y = b.y + b.height / 2; if (x < v.left || x > v.right || y > v.bottom || y < v.top) return null; return { x, y, l: b.left, t: b.top, r: b.right, b: b.bottom, w: b.width, h: b.height }
}, [rowKey, colKey, root])
export const marks = (page) => page.evaluate(() => Object.fromEntries([...document.querySelectorAll('.ssg-touch-handle-mark')].map((e) => {
  const b = e.getBoundingClientRect(); const vis = getComputedStyle(e).visibility !== 'hidden' && b.width > 0
  return [e.className.match(/mark--(\w+)/)?.[1], vis ? { x: b.x + b.width / 2, y: b.y + b.height / 2, w: b.width } : null]
})))
export const bar = (page) => page.evaluate(() => { const e = document.querySelector('.ssg-touch-bar'); if (!e) return null; const b = e.getBoundingClientRect(); return { l: b.left, t: b.top, r: b.right, b: b.bottom, items: [...e.querySelectorAll('button')].map((x) => (x.textContent.trim() || x.getAttribute('aria-label')) + (x.disabled || x.getAttribute('aria-disabled') === 'true' ? '(×)' : '')) } })
export const sheet = (page) => page.evaluate(() => { const e = document.querySelector('.ssg-touch-sheet'); if (!e) return null; const b = e.getBoundingClientRect(); return { t: b.top, b: b.bottom, l: b.left, r: b.right, text: e.innerText.replace(/\s+/g, ' ').slice(0, 500), items: [...e.querySelectorAll('button')].map((x) => (x.textContent.trim() || x.getAttribute('aria-label')) + (x.disabled || x.getAttribute('aria-disabled') === 'true' ? '(×)' : '')) } })
export const btn = async (page, label, scope = 'body') => page.evaluate(([label, scope]) => { const e = [...document.querySelectorAll(`${scope} button`)].filter((x) => x.getClientRects().length > 0).find((x) => (x.textContent.trim() || x.getAttribute('aria-label')) === label || x.textContent.trim().startsWith(label) || x.getAttribute('aria-label') === label); if (!e) return null; e.scrollIntoView({ block: 'nearest' }); const b = e.getBoundingClientRect(); return { x: b.x + b.width / 2, y: b.y + b.height / 2, h: b.height, w: b.width } }, [label, scope])
export const tapBtn = async (page, f, label, scope) => { const p = await btn(page, label, scope); if (!p) throw new Error('ボタンが無い: ' + label); await sleep(60); await f.tap(await btn(page, label, scope)); await sleep(200) }
export const sel = (page, which = 'shift') => page.evaluate((w) => { const g = w === 'shift' ? window.__t.shift.grid() : window.__t.salesGrid; const s = g.getSelection(); return s && s.range ? `${s.range.start.row},${s.range.start.col}-${s.range.end.row},${s.range.end.col}` : JSON.stringify(s) }, which)
export const rows = (page) => page.evaluate(() => JSON.parse(JSON.stringify(window.__t.shift.rows())))
export const salesRows = (page) => page.evaluate(() => { const r = window.__t.sales.rows(); return r.map((x) => `${x.id}|${x.store}|${x.dept}|${x.staff}|${x.qty}|${x.amount}|${JSON.stringify(x.lines)}`) })
export const diff = (a, b) => { const out = []; const m = new Map(a.map((r) => [r.id, r])); for (const r of b) { const p = m.get(r.id); if (!p) { out.push(`+${r.id}`); continue } for (const k of Object.keys(r)) if (r[k] !== p[k]) out.push(`${r.id}.${k}:${p[k]}→${r[k]}`) } for (const r of a) if (!b.some((x) => x.id === r.id)) out.push(`-${r.id}`); return out }
export const scroll = (page, root = '') => page.evaluate((root) => { const e = document.querySelector(`${root} .ssg-scroll-container`); return { x: e.scrollLeft, y: e.scrollTop } }, root)
export const shot = (page, name) => page.screenshot({ path: `${SHOTS}${TAG}-${name}.png` })
