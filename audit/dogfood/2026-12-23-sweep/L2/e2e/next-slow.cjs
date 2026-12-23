// 遅い回線での時系列。CPU 4 倍 + 1.6Mbps / 150ms
const L=require('./lib.cjs');(async()=>{const b=await L.launch();const [,,path,N,cpu='4']=process.argv
for(let i=0;i<+N;i++)for(const [n,p] of (i%2?[['lazy',5618],['full',5617]]:[['full',5617],['lazy',5618]])){
 const ctx=await b.newContext({viewport:{width:1280,height:1000}});const page=await ctx.newPage()
 const html=await (await fetch(`http://localhost:${p}${path}`)).text();const init=new Set([...html.matchAll(/\/_next\/static\/[^"'\\\s]+?\.js/g)].map(m=>m[0]))
 const c=await ctx.newCDPSession(page);await c.send('Network.enable');await c.send('Network.emulateNetworkConditions',{offline:false,latency:150,downloadThroughput:2e5,uploadThroughput:1e5});if(+cpu>1)await c.send('Emulation.setCPUThrottlingRate',{rate:+cpu})
 await page.goto(`http://localhost:${p}${path}`,{waitUntil:'commit'})
 await page.waitForFunction(()=>{const r=document.querySelectorAll('.ssg-root');return r.length&&!document.querySelector('.ssg-root--loading')&&[...r].every(x=>x.querySelector('.ssg-body-row[data-pane=center] [data-ssg-col-key]'))},null,{timeout:120000,polling:'raf'})
 const o=await page.evaluate((init)=>{const R=Math.round;const es=performance.getEntriesByType('resource');const js=es.filter(e=>/\.js$/.test(e.name));const I=js.filter(e=>init.includes(new URL(e.name).pathname)),D=js.filter(e=>!init.includes(new URL(e.name).pathname));return {ready:R(performance.now()),initEnd:R(Math.max(...I.map(e=>e.responseEnd))),lateStart:D.length?R(Math.min(...D.map(e=>e.startTime))):null,late:D.map(e=>[R(e.startTime),R(e.responseEnd),R(e.encodedBodySize/1024)]).join(' | '),otherBefore:es.filter(e=>!/\.js$/.test(e.name)).length}},[...init])
 console.log(path,n,JSON.stringify(o));await ctx.close()}
await b.close()})()
