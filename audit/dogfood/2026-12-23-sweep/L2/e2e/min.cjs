const {launch,sleep}=require('./lib.cjs')
;(async()=>{const b=await launch();const V=['g270-full','g270-lazy','g210-lazy']
const mk=async(v,c,pat)=>{const ctx=await b.newContext({viewport:{width:900,height:800}});const p=await ctx.newPage();p.L=[];p.R=[];const t0=Date.now();p.on('console',m=>{if(m.type()!=='log')p.L.push(m.text().slice(0,200))});p.on('pageerror',e=>p.L.push('PE '+e.message.slice(0,160)));p.on('request',r=>/\.js$/.test(r.url())&&p.R.push([Date.now()-t0,r.url().split('/').pop()]))
 if(pat)await p.route('**/assets/*.js',r=>pat.test(r.request().url())?r.fulfill({status:404,body:''}):r.continue())
 await p.addInitScript(()=>{window.__m=[];const f=()=>{const e=document.querySelector('#below');const y=e&&Math.round(e.getBoundingClientRect().top);if(e&&y!==window.__m.at(-1))window.__m.push(y);requestAnimationFrame(f)};f()})
 await p.goto(`http://127.0.0.1:5619/${v}/?case=${c}`);await sleep(c==='async'?3500:1500);return p}
const rowsN=p=>p.locator('.ssg-body-row[data-row-key]').count()
for(const v of V){let p=await mk(v,'ref');console.log(v,'ref: done',await p.evaluate(()=>window.done),'rows',await rowsN(p),'skel',await p.locator('[class*=skeleton]').count(),JSON.stringify(p.L));await p.context().close()}
for(const v of V){let p=await mk(v,'few');console.log(v,'few: 下の中身の y',JSON.stringify(await p.evaluate(()=>window.__m)));await p.context().close()}
for(const v of V){let p=await mk(v,'async');console.log(v,'async: rowsAt',Math.round(await p.evaluate(()=>window.rowsAt)),'要求',JSON.stringify(p.R.map(x=>x[0]+' '+x[1].slice(0,18))));await p.context().close()}
for(const v of V.slice(1))for(const [c,pat] of [['valid',null],['valid',/rowEdit|changeTracking-|rowValid/],['cell',null],['cell',/rowEdit|rowValid/],['ssrm',null],['ssrm',/serverSide/]]){let p=await mk(v,c,pat);const o={rows:await rowsN(p),bar:(await p.locator('.ssg-root').innerText().catch(()=>'')).match(/行 [\d,]+ \/ [\d,]+/)?.[0]}
 if(c!=='ssrm'){const cell=p.locator('.ssg-body-row[data-row-key="2"] [data-ssg-col-key="name"]').first();await cell.dblclick();await sleep(150);await p.keyboard.press('Control+A');await p.keyboard.press('Backspace');await p.keyboard.press('Enter');await sleep(300);o.name=await p.evaluate(()=>window.rows()[1].name);o.changes=await p.evaluate(()=>{const c=window.grid().getChanges();return c.rowCount});
  await p.keyboard.press('Escape');await p.keyboard.press('Escape');await sleep(100);await p.locator('.ssg-body-row[data-row-key="4"] [data-ssg-col-key="name"]').first().click();await p.keyboard.press('Delete');await sleep(300);o.del=await p.evaluate(()=>window.rows()[3].name)}
 else{o.calls=await p.evaluate(()=>window.calls||0);await p.screenshot({path:`out/min.ssrm.${pat?'ng':'ok'}.png`})}
 console.log(v,c,pat?'404':'ok',JSON.stringify(o),JSON.stringify(p.L.filter(x=>!/Failed to load resource/.test(x))).slice(0,260));await p.context().close()}
await b.close()})()
