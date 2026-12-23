const L=require('./lib.cjs');(async()=>{const b=await L.launch();
const [,,delayA]=process.argv; const D=+delayA||0
for(const q of ['?native=1','','?restore=1','?native=1&restore=1','?page=async','?page=editors'])for(const [n,p] of [['full',5615],['lazy',5616]]){
 const ctx=await b.newContext({viewport:{width:1500,height:900}});const page=await ctx.newPage();const logs=[];page.on('console',m=>logs.push(m.type()+' '+m.text().slice(0,200)));page.on('pageerror',e=>logs.push('PE '+(e.stack||e.message).slice(0,300)))
 const html=await (await fetch(`http://localhost:${p}/`)).text(); const init=new Set([...html.matchAll(/assets\/[^"]+\.js/g)].map(m=>'/'+m[0]))
 if(D)await page.route(/\.js$/,async r=>{const u=new URL(r.request().url()).pathname;if(!init.has(u))await L.sleep(D);await r.continue()})
 await page.addInitScript(()=>{window.__s=[];let last='';const f=()=>{const s=JSON.stringify({root:document.querySelectorAll('.ssg-root').length,ld:document.querySelectorAll('.ssg-root--loading').length,rows:document.querySelectorAll('.ssg-body-row[data-row-key][data-pane=center]').length>0,fb:!!document.querySelector('#async-fallback')});if(s!==last){last=s;window.__s.push([Math.round(performance.now()),s])}requestAnimationFrame(f)};f()})
 await page.goto(`http://localhost:${p}/${q}`);await L.sleep(3500+D)
 const r=await page.evaluate(()=>({s:window.__s.map(x=>x.join(' ')),log:window.__log.filter(l=>!/activeCell/.test(l.kind)).map(l=>l.t+' '+l.kind+' '+JSON.stringify(l.detail??''))}))
 console.log(`== ${q} ${n} D=${D}\n  dom ${r.s.join('\n      ')}\n  log ${r.log.join(' | ')}\n  console ${logs.join('\n   ')||'-'}`)
 if(q.includes('restore')){console.log('  sort/scroll', await page.evaluate(()=>{const g=window.__app?.grid();return g?JSON.stringify([g.getState().sort,g.getScrollPosition(), document.querySelector('.ssg-body-row[data-row-key]')?.dataset.rowKey]):'no grid'}).catch(e=>e.message))}
 await ctx.close()}
await b.close()})()
