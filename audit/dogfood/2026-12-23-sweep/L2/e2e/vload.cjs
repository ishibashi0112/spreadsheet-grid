// Vite(Solid): 初期 JS / 使えるまで / 全部(gzip KB、ファイル数)と遅い回線の「使えるまで」
const {launch,sleep}=require('./lib.cjs');(async()=>{const b=await launch()
const T=[['p5 #stock',5611,5612,'/#stock'],['p5 #orders',5611,5612,'/#orders'],['s2',5613,5614,'/'],['sv(date は native = 後読みなし)',5615,5616,'/?native=1'],['sv(date 既定)',5615,5616,'/']]
for(const [n,pf,pl,path] of T)for(let i=0;i<4;i++)for(const [e,port] of (i%2?[['lazy',pl],['.',pf]]:[['.',pf],['lazy',pl]])){const c=await b.newContext({viewport:{width:1400,height:900}});const p=await c.newPage();const cdp=await c.newCDPSession(p);await cdp.send('Network.enable')
const slow=i>0;if(slow)await cdp.send('Network.emulateNetworkConditions',{offline:false,latency:150,downloadThroughput:1.6e6/8,uploadThroughput:7.5e5/8});if(slow)await cdp.send('Emulation.setCPUThrottlingRate',{rate:4})
await p.addInitScript(()=>{const f=()=>{if(document.querySelector('.ssg-body-row[data-row-key][data-pane=center]'))window.__rd=performance.now();else requestAnimationFrame(f)};f()})
const html=await (await fetch(`http://127.0.0.1:${port}/`)).text();await p.goto(`http://127.0.0.1:${port}${path}`,{waitUntil:'commit'});await p.waitForFunction(()=>window.__rd,null,{timeout:60000});if(!slow)await sleep(2500)
const r=await p.evaluate(h=>{const R=performance.getEntriesByType('resource').filter(x=>/\.js$/.test(x.name));const s=a=>[+(a.reduce((q,x)=>q+x.encodedBodySize,0)/1024).toFixed(1),a.length];return{rd:Math.round(window.__rd),init:s(R.filter(x=>h.includes(x.name.split('/').pop()))),ready:s(R.filter(x=>x.responseEnd&&x.responseEnd<window.__rd)),all:s(R)}},html)
console.log(n,e,slow?'遅い回線 '+r.rd+'ms':'初期 '+r.init+' / 使えるまで '+r.ready+' / 全部 '+r.all);await c.close()}
await b.close()})()
