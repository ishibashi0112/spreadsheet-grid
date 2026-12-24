import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path'
const root = process.cwd(); const dev = process.env.DEV === '1'
let vite; const S = {}
if (dev) { const { createServer } = await import('vite'); vite = await createServer({ server: { middlewareMode: true, hmr: { port: 5618 } }, appType: 'custom' }) }
else for (const e of ['full', 'lazy']) S[e] = { t: fs.readFileSync(`dist-${e}/client/index.html`, 'utf8'), r: (await import(`${root}/dist-${e}/server/entry-server.js`)).render }
http.createServer(async (q, s) => { try {
  const u = new URL(q.url, 'http://x')
  if (dev) return vite.middlewares(q, s, async () => { const t = await vite.transformIndexHtml(u.pathname, fs.readFileSync('index.html', 'utf8')); const { render } = await vite.ssrLoadModule('/src/entry-server.tsx'); const o = render(u.search); s.setHeader('content-type', 'text/html'); s.end(t.replace('<!--head-->', o.head).replace('<!--app-->', o.html)) })
  const m = u.pathname.match(/^\/(full|lazy)(\/.*)$/); if (!m) { s.statusCode = 404; return s.end() }
  if (m[2] === '/') { const o = S[m[1]].r(u.search); s.setHeader('content-type', 'text/html'); return s.end(S[m[1]].t.replace('<!--head-->', o.head).replace('<!--app-->', o.html)) }
  const f = path.join(root, `dist-${m[1]}/client`, m[2]); if (!fs.existsSync(f)) { s.statusCode = 404; return s.end() }
  s.setHeader('content-type', f.endsWith('.js') ? 'text/javascript' : f.endsWith('.css') ? 'text/css' : 'text/plain'); s.end(fs.readFileSync(f))
} catch (e) { console.error(e); s.statusCode = 500; s.end(String(e.stack)) } }).listen(5619, () => console.log('ok'))
