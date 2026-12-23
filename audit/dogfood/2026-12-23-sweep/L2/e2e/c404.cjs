// 発注の画面(p5)で、後読みのチャンクが 404 になったとき。.(5611)では同じ名前のチャンクが無いので関係ない
const {launch,sleep}=require('./lib.cjs')
;(async()=>{const b=await launch()
for(const [pat,tag] of [[null,'なし'],[/(rowEdit-J6|changeTracking-MY|diffView|pagination-NE)/,'rowEdit+changeTracking+diffView+pagination']]){
 const ctx=await b.newContext({viewport:{width:1500,height:900}});const page=await ctx.newPage();const logs=[];let hits=0
 page.on('console',m=>{if(m.type()!='log')logs.push(`[${m.type()}] ${m.text().slice(0,260)}`)});page.on('pageerror',e=>logs.push('PE '+e.message.slice(0,200)))
 let block=true
 if(pat)await page.route('**/assets/*.js',r=>{if(block&&pat.test(r.request().url())){hits++;return r.fulfill({status:404,contentType:'text/html',body:'<h1>404</h1>'})}return r.continue()})
 await page.goto('http://127.0.0.1:5612/#orders');await page.locator('.ssg-body-row').first().waitFor();await sleep(1200)
 const od=x=>page.evaluate(`(()=>{const s=window.__p5.orders;const g=s.grid();return (${x})})()`)
 const cell=(k,c)=>page.locator(`.ssg-body-row[data-row-key="${k}"] [data-ssg-col-key="${c}"]`).first()
 console.log('==',tag,'hits',hits);console.log(' 起動後',JSON.stringify(logs.splice(0)))
 console.log(' pager',await page.locator('[class*=pager]').count(),'骨組み',await page.locator('[class*=skeleton]').count())
 // 必須の品名を空にする
 await cell(5,'itemName').dblclick();await sleep(200);await page.keyboard.press('Control+A');await page.keyboard.press('Backspace');await page.keyboard.press('Enter');await sleep(400)
 console.log(' 品名(必須)を空にして Enter →',JSON.stringify(await od('s.snapshotRows().find(r=>r.id===5).itemName')))
 await page.keyboard.press('Escape');await sleep(150);await page.keyboard.press('Escape');await sleep(200)
 await cell(2,'qty').dblclick();await sleep(150);await page.keyboard.press('Control+A');await page.keyboard.type('999');await page.keyboard.press('Enter');await sleep(400)
 console.log(' 数量 999 →',await od('s.snapshotRows().find(r=>r.id===2).qty'),'getChanges',JSON.stringify(await od('(()=>{const c=g.getChanges();return {rows:c.rowCount,cells:c.cellCount}})()')),'帯',await page.locator('[data-testid=diff-summary]').textContent())
 await page.screenshot({path:`out/c404.${pat?'ng':'ok'}.png`})
 console.log(' ログ',JSON.stringify(logs.splice(0)))
 // 復旧: 404 が直った後、別の画面へ行って戻る / preload
 if(pat){block=false;await page.goto('http://127.0.0.1:5612/#stock').catch(()=>{});await sleep(1500);await page.goto('http://127.0.0.1:5612/#orders');await sleep(1800);console.log(' 直った後に画面を行き来: pager',await page.locator('[class*=pager]').count(),JSON.stringify(logs.splice(0)))
 }
 await ctx.close()}
await b.close()})()
