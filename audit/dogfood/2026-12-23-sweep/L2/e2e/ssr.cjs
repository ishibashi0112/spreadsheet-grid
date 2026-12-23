const {launch,sleep}=require('./lib.cjs')
const base=process.env.B||'http://127.0.0.1:5619', es=(process.env.E||'full,lazy').split(',')
;(async()=>{const b=await launch()
for(const m of ['','?date','?few','?few-date','?total','?page'])for(const e of es){
 const ctx=await b.newContext({viewport:{width:900,height:800}});const url=`${base}${e?'/'+e:''}/${m}`
 // server html
 const nj=await b.newContext({viewport:{width:900,height:800},javaScriptEnabled:false});const p0=await nj.newPage();await p0.goto(url)
 const q=()=>({rows:[...document.querySelectorAll('.ssg-body-row')].filter(e=>e.offsetParent).length,skel:!!document.querySelector('[class*=skeleton]'),h:Math.round(([...document.querySelectorAll('#app main > *')].filter(e=>e.offsetHeight&&e.id!=='below').at(-1)||{}).getBoundingClientRect?.().height||0),below:Math.round(document.querySelector('#below').getBoundingClientRect().top),text:[...document.querySelectorAll('#app [class*=bottom-bar],#app [class*=bar-chip]')].map(e=>e.innerText).join('|').replace(/\s+/g,' ').slice(0,70)})
 const s=await p0.evaluate(q).catch(x=>x.message.slice(0,80));if(m.includes('date'))await p0.screenshot({path:`out/ssr.${e||'dev'}.${m.slice(1)}.nojs.png`});await nj.close()
 const page=await ctx.newPage();const logs=[];page.on('console',m=>logs.push(`[${m.type()}] ${m.text().slice(0,250)}`));page.on('pageerror',e=>logs.push('PE '+e.message.slice(0,250)))
 await page.addInitScript(()=>{window.__cls=0;new PerformanceObserver(l=>{for(const e of l.getEntries())window.__cls+=e.value}).observe({type:'layout-shift',buffered:true})})
 await page.goto(url);await sleep(1800);const c=await page.evaluate(q)
 const x=await page.evaluate(()=>({ref:window.__ref,cls:+window.__cls.toFixed(4)}))
 // 編集できるか
 let ed;try{await page.locator('.ssg-body-row [data-ssg-col-key="name"]').first().dblclick({timeout:3000});await page.keyboard.press('Control+a');await page.keyboard.type('変更');await page.keyboard.press('Enter');await sleep(200);ed=await page.locator('.ssg-body-row [data-ssg-col-key="name"]').first().innerText()}catch(z){ed='ERR '+z.message.slice(0,80)}
 console.log(e||'dev',m||'(なし)','\n  server',JSON.stringify(s),'\n  client',JSON.stringify(c),JSON.stringify(x),'edit',ed,'logs',JSON.stringify(logs));await ctx.close()}
await b.close()})()
