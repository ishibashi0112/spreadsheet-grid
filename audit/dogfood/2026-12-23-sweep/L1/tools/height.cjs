const T=require('./lz.cjs')
;(async()=>{for(const f of ['find','totalRow','pinned','groups','headerFilters','pagination','rowHeight','autoHeight','newRow'])for(const o of ['n=5','n=100','n=5&h=300','n=0']){
 const R={};for(const v of ['full','lazy']){const b=await require('playwright').chromium.launch();const p=await (await b.newContext({viewport:{width:900,height:700}})).newPage();
 await p.addInitScript(()=>{window.S=[];const f=()=>{const r=[...document.querySelectorAll('.ssg-root')][0];if(r){const s=(r.closest('[inert]')?'骨':'表')+Math.round(r.getBoundingClientRect().height)+'/下'+Math.round(document.querySelector('#after').getBoundingClientRect().top);if(window.S.at(-1)!==s)window.S.push(s)}requestAnimationFrame(f)};requestAnimationFrame(f)})
 if(v=='lazy')await p.route(/assets\/(?!index)[^/]*\.js/,async r=>{await new Promise(x=>setTimeout(x,300));r.continue()})
 await p.goto(`http://127.0.0.1:5601/LZ-${v}/?case=Height&f=${f}&${o}`);await p.waitForTimeout(1100);R[v]=await p.evaluate(()=>window.S);if(v=='lazy'&&f=='totalRow'&&o=='n=5')await p.screenshot({path:'shots/h.png'});await b.close()}
 console.log(f,o,JSON.stringify(R))}})()
