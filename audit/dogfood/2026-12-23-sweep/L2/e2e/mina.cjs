const {launch,sleep}=require('./lib.cjs');(async()=>{const b=await launch()
for(const v of ['g270-full','g270-lazy','g210-lazy'])for(const c of ['async','a2','a3','a4','a5'])for(let i=0;i<2;i++){const ctx=await b.newContext({viewport:{width:900,height:700}});const p=await ctx.newPage()
await p.addInitScript(()=>{const f=()=>{if(document.querySelector('.ssg-body-row[data-row-key]'))window.__rd=Math.round(performance.now());else requestAnimationFrame(f)};f()})
await p.goto(`http://127.0.0.1:5619/${v}/?case=${c}`);await p.waitForFunction(()=>window.__rd);await sleep(300)
console.log(v,c,JSON.stringify(await p.evaluate(()=>({rowsAt:Math.round(window.rowsAt),ready:window.__rd,feat:performance.getEntriesByType('resource').filter(e=>/(dateTimeEditors|pagination|totalRow)/.test(e.name)).map(e=>Math.round(e.startTime))}))));await ctx.close()}
await b.close()})()
