const { open, done } = require('./lib.cjs')
;(async()=>{ // F
 const { chromium } = require('playwright'); 
 const h0 = await open('t=life',{prod:false,page:'ext.html'}); const pg=await h0.page.context().newPage(); const L=[]; pg.on('console',m=>L.push(m.type()+' '+m.text().slice(0,400))); pg.on('pageerror',e=>L.push('ERR '+(e.stack||e.message).slice(0,900))); await pg.goto('http://localhost:5440/ext.html?t=asy&n=40'); await pg.waitForTimeout(3000); console.log('F',(await pg.evaluate(()=>document.body.innerHTML.slice(0,300))),L); 
 await h0.close()
 // E
 for (const w of [600,2000]) { const h=await open('t=asy&latest=1',{prod:true,page:'ext.html'}); const c=(i,k)=>h.page.locator(`#main .ssg-body-row[data-row-key]:not(.ssg-body-row--new) [data-ssg-col-key=${k}]`).nth(i); await c(1,'name').dblclick(); await h.page.keyboard.type('Q'); await h.ev(()=>{T.srv(x=>x.slice(1));T.ref();T.flush()}); await h.page.keyboard.press('Enter'); await h.wait(w); console.log('E',w,await h.ev(()=>[P.dom().slice(0,3),T.rows().length,document.querySelectorAll('#fb').length])); await c(4,'name').click(); await h.page.keyboard.type('ZZ'); await h.page.keyboard.press('Enter'); await h.wait(500); console.log(' その後の編集',await h.ev(()=>[P.dom().slice(0,3),T.rows().slice(0,6).map(x=>x.name)])); await h.close() }
 await done()})()