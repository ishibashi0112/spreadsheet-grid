const http=require('http'),fs=require('fs'),path=require('path'),zlib=require('zlib')
const T={'.html':'text/html; charset=utf-8','.js':'text/javascript','.css':'text/css'}
const map={5611:'p5/dist-full',5612:'p5/dist-lazy',5613:'s2/dist-full',5614:'s2/dist-lazy',5615:'sv/dist-full',5616:'sv/dist-lazy'}
const cache=new Map()
for(const [port,dir] of Object.entries(map)) http.createServer((q,r)=>{
  let p=decodeURIComponent(q.url.split('?')[0]); if(p==='/')p='/index.html'
  const f=path.join(__dirname,'..',dir,p)
  if(!fs.existsSync(f)||fs.statSync(f).isDirectory()){r.writeHead(404);return r.end('nf')}
  const m=f+fs.statSync(f).mtimeMs
  if(!cache.has(m))cache.set(m,zlib.gzipSync(fs.readFileSync(f),{level:9}))
  r.writeHead(200,{'content-type':T[path.extname(f)]||'application/octet-stream','content-encoding':'gzip','cache-control':p.startsWith('/assets')?'public,max-age=31536000,immutable':'no-cache'});r.end(cache.get(m))
}).listen(port)
