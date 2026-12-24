// node net.cjs <apps,> <prof> <rounds> [port]  full/lazy を交互に
const {chromium}=require('playwright')
const PROF={none:null,'4g':[9e6,60],'s4g':[1.6e6,150],'3g':[5e5,400]}
const [,,apps,prof,rounds='2',port='5602']=process.argv
const Q={P3:'?rows=50000'}
const init=()=>{const t=window.__t={cls:0,sh:[]};
 new PerformanceObserver(l=>{for(const e of l.getEntries()){if(!e.hadRecentInput){t.cls+=e.value;t.sh.push([Math.round(e.startTime),+e.value.toFixed(4),(e.sources||[]).slice(0,3).map(s=>s.node&&(s.node.className||s.node.nodeName)+' '+Math.round(s.previousRect.y)+'>'+Math.round(s.currentRect.y))])}}}).observe({type:'layout-shift',buffered:true})
 const f=()=>{const n=performance.now();const roots=[...document.querySelectorAll('.ssg-root')];
  const ph=roots.find(r=>r.closest('[inert]')),gr=roots.find(r=>!r.closest('[inert]'));
  if(ph&&!t.ph){t.ph=n;t.phH=ph.getBoundingClientRect().height} if(ph)t.phH2=ph.getBoundingClientRect().height
  if(document.querySelector('#root')?.childElementCount&&!t.app)t.app=n
  if(gr&&!t.grid){t.grid=n;t.gH=gr.getBoundingClientRect().height}
  if(gr&&!t.row&&[...gr.querySelectorAll('[data-row-key]')].some(r=>!/skeleton|loading/.test(r.className)&&!r.querySelector('[class*=skeleton]')&&r.textContent.trim().length>5)){t.row=n;t.gH2=gr.getBoundingClientRect().height}
  requestAnimationFrame(f)};requestAnimationFrame(f)}
;(async()=>{for(let r=0;r<+rounds;r++)for(const a of apps.split(','))for(const v of r%2?['lazy','full']:['full','lazy']){
 const b=await chromium.launch();const c=await b.newContext({ignoreHTTPSErrors:true,viewport:{width:1280,height:800}});const p=await c.newPage();await p.addInitScript(init)
 const cdp=await c.newCDPSession(p);await cdp.send('Network.enable');const P=PROF[prof];if(P)await cdp.send('Network.emulateNetworkConditions',{offline:false,downloadThroughput:P[0]/8,uploadThroughput:P[0]/8,latency:P[1]})
 const err=[];p.on('pageerror',e=>err.push(String(e)));p.on('console',m=>m.type()=='error'&&err.push(m.text()))
 const u=`${port=='5602'?'https':'http'}://127.0.0.1:${port}/${a}-${v}/${Q[a]||''}`
 await p.goto(u,{waitUntil:'commit'});await p.waitForFunction(()=>window.__t.row,null,{timeout:90000}).catch(()=>err.push('行が出ない'))
 const t=await p.evaluate(()=>({...window.__t}))
 const get=()=>p.evaluate(()=>performance.getEntriesByType('resource').filter(e=>/\.js$/.test(e.name)).map(e=>[e.name.split('/').pop(),Math.round(e.startTime),Math.round(e.responseEnd),e.encodedBodySize]))
 const before=(await get()).filter(e=>e[2]<=t.row&&e[3]>0)
 await p.waitForTimeout(prof=='3g'?6000:2500);const t2=await p.evaluate(()=>window.__t);const res2=await get()
 const kb=x=>(x.reduce((s,e)=>s+e[3],0)/1024).toFixed(1),R=x=>x===undefined?'-':Math.round(x)
 console.log(prof,a,v,'app',R(t.app),'骨組み',R(t.ph),'表',R(t.grid),'行',R(t.row),'| 行までのJS',before.length,kb(before)+'KB','後で',res2.length,kb(res2)+'KB','| CLS',t2.cls.toFixed(4),JSON.stringify(t2.sh.slice(0,3)),'高さ',R(t2.phH),R(t2.phH2),R(t2.gH),R(t2.gH2),err.length?err.slice(0,2):'')
 if(process.env.V)console.log(res2.map(e=>e.join(' ')).join('\n'))
 await b.close()}})()
