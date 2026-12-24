// 読み込みの時系列・大きさ・CLS・コンソール。引数: slow で Fast 3G 相当
const L=require('./lib.cjs');const zlib=require('zlib');(async()=>{const b=await L.launch();const slow=process.argv[2]==='slow';const N=+process.argv[3]||1
const pages=(process.argv[4]||'/,/plain,/orders,/features,/add-later').split(',')
for(const path of pages)for(let i=0;i<N;i++)for(const [n,p] of [['full',5617],['lazy',5618]]){
 const ctx=await b.newContext({viewport:{width:1280,height:1000}});const page=await ctx.newPage();const logs=[];page.on('console',m=>logs.push(m.type()+' '+m.text().slice(0,250)));page.on('pageerror',e=>logs.push('PE '+e.message.slice(0,300)))
 const html=await (await fetch(`http://localhost:${p}${path}`)).text();const init=new Set([...html.matchAll(/\/_next\/static\/[^"'\\\s]+?\.js/g)].map(m=>m[0]))
 const files=new Map();page.on('response',async r=>{const u=new URL(r.url()).pathname;if(!u.endsWith('.js'))return;const t=Date.now();try{const x=await r.body();files.set(u,{gz:zlib.gzipSync(x,{level:9}).length,init:init.has(u),t})}catch{}})
 if(slow){const c=await ctx.newCDPSession(page);await c.send('Network.enable');await c.send('Network.emulateNetworkConditions',{offline:false,latency:150,downloadThroughput:1.6e6/8,uploadThroughput:750e3/8});await c.send('Emulation.setCPUThrottlingRate',{rate:4})}
 await page.addInitScript(()=>{window.__cls=0;new PerformanceObserver(l=>{for(const e of l.getEntries())window.__cls+=e.value}).observe({type:'layout-shift',buffered:true});window.__tl=[];let last='';const f=()=>{const roots=[...document.querySelectorAll('.ssg-root')];const s=JSON.stringify({r:roots.length,ld:document.querySelectorAll('.ssg-root--loading').length,rows:document.querySelectorAll('.ssg-body-row[data-row-key][data-pane=center] [data-ssg-col-key]').length>0,h:roots.map(r=>Math.round(r.getBoundingClientRect().height)).join('/')});if(s!==last){last=s;window.__tl.push([Math.round(performance.now()),s])}requestAnimationFrame(f)};requestAnimationFrame(f)})
 const t0=Date.now();await page.goto(`http://localhost:${p}${path}`,{waitUntil:'commit'})
 let ready=null
 if(path!=='/'){await page.waitForFunction(()=>{const r=document.querySelectorAll('.ssg-root');return r.length&&!document.querySelector('.ssg-root--loading')&&[...r].every(x=>x.querySelector('.ssg-body-row[data-pane=center] [data-ssg-col-key]'))},null,{timeout:120000,polling:'raf'});ready=await page.evaluate(()=>Math.round(performance.now()))}
 const at=Date.now();await L.sleep(slow?8000:1800)
 const s=(f)=>([...files.values()].filter(f).reduce((a,x)=>a+x.gz,0)/1024).toFixed(1)
 const o=await page.evaluate(()=>({cls:+window.__cls.toFixed(4),tl:window.__tl.map(x=>x.join(' ')),ev:(window.__events??[]).map(e=>e.msg)}))
 console.log(path,n,'初期',s(x=>x.init),'使えるまで',s(x=>x.t<=at),'全部',s(()=>1),'ファイル',files.size,'使えるまでの後読みファイル',[...files.values()].filter(x=>!x.init&&x.t<=at).length,'ready',ready,'CLS',o.cls,'ev',o.ev.join(' ; '),'log',logs.join('|')||'-');if(i==0&&!slow)console.log('   ',o.tl.join('\n    '))
 if(i==0&&!slow)await page.screenshot({path:`out/next${path.replace(/\//g,'_')}.${n}.png`});await ctx.close()}
await b.close()})()
