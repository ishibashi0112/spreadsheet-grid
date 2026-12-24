const L=require('./lib.cjs');(async()=>{const b=await L.launch()
for(let i=0;i<2;i++)for(const D of [0,500,1000])for(const p of [5615,5616]){ if(p==5615&&D)continue
 const ctx=await b.newContext({viewport:{width:1500,height:900}});const page=await ctx.newPage()
 const html=await (await fetch(`http://localhost:${p}/`)).text(); const init=new Set([...html.matchAll(/assets\/[^"]+\.js/g)].map(m=>'/'+m[0]))
 let t0,first,last;await page.route(/\.js$/,async r=>{const u=new URL(r.request().url()).pathname;if(!init.has(u)){const t=await page.evaluate(()=>Math.round(performance.now())).catch(()=>-1);first??=t;last=t;await L.sleep(D)}await r.continue()})
 await page.addInitScript(()=>{const f=()=>{if(!window.__sk&&document.querySelector('.ssg-root--loading'))window.__sk=Math.round(performance.now());if(!window.__rd&&document.querySelector('.ssg-body-row[data-row-key][data-pane=center]'))window.__rd=Math.round(performance.now());else requestAnimationFrame(f)};f()})
 await page.goto(`http://localhost:${p}/?page=async`);await page.waitForFunction(()=>window.__rd,null,{timeout:20000});
 console.log(p==5615?'full':'lazy','D',D,'chunk req first/last',first,last,JSON.stringify(await page.evaluate(()=>({fetchEnd:window.__log.find(l=>l.kind=='fetch:end')?.t,ref:window.__log.find(l=>l.kind=='ref')?.t,skeleton:window.__sk,ready:window.__rd}))));await ctx.close()}
await b.close()})()
