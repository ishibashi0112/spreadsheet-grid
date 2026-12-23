const {launch,sleep}=require('./lib.cjs')
const [,,url,tag]=process.argv
;(async()=>{const b=await launch();const ctx=await b.newContext({viewport:{width:1400,height:900}});const page=await ctx.newPage();const logs=[]
page.on('console',m=>logs.push(m.text().slice(0,200)));page.on('pageerror',e=>logs.push('PE '+e.message))
const cdp=await ctx.newCDPSession(page);await cdp.send('HeapProfiler.enable')
const M=async t=>{for(let i=0;i<4;i++){await cdp.send('HeapProfiler.collectGarbage');await sleep(150)}const h=await cdp.send('Runtime.getHeapUsage'),d=await cdp.send('Memory.getDOMCounters');console.log(tag,t,'heapMB',(h.usedSize/1048576).toFixed(2),'nodes',d.nodes,'listeners',d.jsEventListeners)}
await page.goto(url);const root=page.locator('.ssg-root').first();await page.locator('.ssg-body-row').first().waitFor();await sleep(1500)
const t=page.locator('[data-testid=toggle], #btn-toggle-mount').first()
await M('start')
const cyc=async(n)=>{for(let i=0;i<n;i++){await t.click();await root.waitFor({state:'detached'});await t.click();await page.locator('.ssg-body-row').first().waitFor();await sleep(60)}await sleep(1200)}
await cyc(3);await M('x3');await cyc(30);await M('x33');await cyc(30);await M('x63')
await t.click();await root.waitFor({state:'detached'});await sleep(800);await M('unmounted');await t.click();await page.locator('.ssg-body-row').first().waitFor();await sleep(800)
await M('scroll0')
const S=async n=>{await page.evaluate(async n=>{const e=[...document.querySelectorAll('.ssg-root *')].find(e=>e.scrollHeight>e.clientHeight+50&&getComputedStyle(e).overflowY!=='visible');const f=()=>new Promise(r=>requestAnimationFrame(r));for(let k=0;k<n;k++){for(let i=0;i<=40;i++){e.scrollTop=(e.scrollHeight-e.clientHeight)*i/40;e.scrollLeft=(e.scrollWidth-e.clientWidth)*i/40;await f()}e.scrollTop=0;e.scrollLeft=0;await f()}},n);await sleep(1200)}
await S(5);await M('scroll x5');await S(15);await M('scroll x20')
console.log(tag,'logs',JSON.stringify(logs));await b.close()})().catch(e=>{console.error(tag,e.message);process.exit(1)})
