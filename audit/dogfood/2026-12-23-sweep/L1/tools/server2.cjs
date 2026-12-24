// /<name>/... を L1/dist/<name>/ から gzip で配る。ポート 5601。?は無視。/__ctl で遅延や 404 は page.route 側でやる
const http2=require("http2"),fs=require('fs'),path=require('path'),zlib=require('zlib')
const ROOT=path.join(__dirname,'../dist'); const T={'.html':'text/html; charset=utf-8','.js':'text/javascript','.css':'text/css','.svg':'image/svg+xml','.json':'application/json'}
const cache=new Map()
const CSP=process.env.CSP
http2.createSecureServer({key:fs.readFileSync(path.join(__dirname,"k.pem")),cert:fs.readFileSync(path.join(__dirname,"c.pem")),allowHTTP1:true},(q,s)=>{let u=decodeURIComponent(q.url.split('?')[0]); if(u.endsWith('/'))u+='index.html'; const f=path.join(ROOT,u); if(!f.startsWith(ROOT)||!fs.existsSync(f)||fs.statSync(f).isDirectory()){s.writeHead(404);return s.end('nf')}
 const m=fs.statSync(f).mtimeMs; let c=cache.get(f); if(!c||c.m!==m){c={m,b:zlib.gzipSync(fs.readFileSync(f))};cache.set(f,c)}
 const h={'content-type':T[path.extname(f)]||'application/octet-stream','content-encoding':'gzip','content-length':c.b.length,'cache-control':u.includes('/assets/')?'max-age=31536000':'no-cache'}; if(CSP)h['content-security-policy']=CSP; s.writeHead(200,h); s.end(c.b)}).listen(+process.argv[2]||5601,()=>console.log('up'))
