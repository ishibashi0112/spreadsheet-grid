import {createRequire} from 'node:module';import http from 'node:http';import fs from 'node:fs';
const {chromium}=createRequire('/tmp/')('playwright');
const srv=http.createServer((q,r)=>{const p='/tmp/lz/app'+q.url.split('?')[0];try{const b=fs.readFileSync(p.endsWith('/')?p+'index.html':p);r.setHeader('content-type',p.endsWith('.js')?'text/javascript':p.endsWith('.css')?'text/css':'text/html');r.end(b)}catch{r.statusCode=404;r.end()}}).listen(5199);
const br=await chromium.launch();
const med=a=>a.sort((x,y)=>x-y)[a.length>>1];
for(const net of [null,{d:1.6e6/8,l:150}])for(const k of ['old','new']){const R=[];for(let i=0;i<5;i++){const pg=await br.newPage({viewport:{width:1200,height:800}});const c=await pg.context().newCDPSession(pg);await c.send('Emulation.setCPUThrottlingRate',{rate:6});if(net){await c.send('Network.enable');await c.send('Network.emulateNetworkConditions',{offline:false,latency:net.l,downloadThroughput:net.d,uploadThroughput:net.d})}
 let bytes=0;const errs=[];pg.on('pageerror',e=>errs.push(e.message));
 await pg.addInitScript(()=>{const t0=performance.now();const it=setInterval(()=>{if(!window.tRow&&document.querySelector('.ssg-body-cell'))window.tRow=performance.now();if(!window.tFilter&&document.querySelector('.ssg-header-actions button,.ssg-icon-btn'))window.tFilter=performance.now()},10)});
 await pg.goto(`http://localhost:5199/${k}/?n=10000`);await pg.waitForTimeout(net?6000:3000);
 const r=await pg.evaluate(()=>({row:tRow,btn:tFilter,cls,longs,after:Math.max(0,...frames.filter(f=>f[0]>tRow+30).map(f=>f[1]))}));if(errs.length)console.log(errs);if(i==4)console.log(k,JSON.stringify(r.longs));R.push(r);await pg.close()}
 console.log(k,net?'1.6Mbps':'速い回線','CPU1/6','最初の行',Math.round(med(R.map(r=>r.row))),'その後の最長フレーム',med(R.map(r=>r.after)),'cls',med(R.map(r=>r.cls)))}
await br.close();srv.close();
