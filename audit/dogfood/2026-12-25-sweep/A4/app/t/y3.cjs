const { open, done } = require('./lib.cjs')
;(async()=>{ for (const prod of [true,false]) { const h = await open(`t=thrower&on=cell&eb=1`,{prod,page:'ext.html'}); const {page,ev}=h; 
 await ev(()=>{ T.grid.applyRows((r)=>r.map((x,i)=>i===2?{...x,dept:'X'}:x)); T.flush() }).catch(()=>{}); await h.wait(200)
 const s=()=>ev(()=>document.querySelector('#main').innerHTML.slice(0,200)); console.log(prod,'1',await s()); await ev(()=>{T.on=''}); for(let i=0;i<4;i++){ if(await page.locator('#retry').count()) await page.locator('#retry').click(); await h.wait(200); console.log(' 押した',i,await s()) }
 console.log(h.cons.map(x=>x.join(' ').slice(0,300))); await h.close() } await done()})()