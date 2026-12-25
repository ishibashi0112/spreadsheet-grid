import { open, w, done } from './lib.mjs'
import fs from 'node:fs'
const o = JSON.parse(fs.readFileSync('ssr/out.json')); const h = fs.readFileSync('ssr.html', 'utf8')
for (const [tz, loc] of [['America/Los_Angeles', 'de-DE'], ['Pacific/Kiritimati', 'ja-JP']]) for (const s of (process.argv[2]?.split(',') ?? Object.keys(o))) {
  const p = await open('basic', { ctx: { timezoneId: tz, locale: loc, colorScheme: 'dark' }, path: 'about:blank' })
  await p.route('**/hyd*', async (r) => { if (!r.request().url().includes('?s=')) return r.continue(); r.fulfill({ contentType: 'text/html; charset=utf-8', body: h.replace('<!--app-->', o[s]).replace('<script type="module" src', '<script type="module">import R from "/@react-refresh";R.injectIntoGlobalHook(window);window.$RefreshReg$=()=>{};window.$RefreshSig$=()=>(t)=>t;</script><script type="module" src') }) })
  await p.goto('http://127.0.0.1:5360/hyd?s=' + s); await w(p, 1500)
  const r = await p.evaluate(() => [window.__e, document.querySelectorAll('.ssg-root').length, document.querySelectorAll('.ssg-body-row').length, document.querySelector('.ssg-body-row')?.textContent.slice(0, 40)])
  if (process.env.V) { const srv = await p.evaluate(async (u) => { const t = await (await fetch(u)).text(); const d = new DOMParser().parseFromString(t, 'text/html'); const T = (r) => { const o = []; const w = document.createTreeWalker(r, 4); while (w.nextNode()) o.push(w.currentNode.data); return o }; return [T(d.getElementById('root')).slice(0, 12), T(document.getElementById('root')).slice(0, 12)] }, location => 0).catch(() => 0); const full = await p.evaluate(() => window.__full); console.log(JSON.stringify(full)?.slice(0, 3500)); } else console.log(tz.slice(0, 8), s, JSON.stringify(r), ); await p.context().close()
}
await done()