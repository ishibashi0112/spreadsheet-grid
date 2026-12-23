const L=require('./lib.cjs');const fs=require('fs');(async()=>{const b=await L.launch()
const D=+process.argv[2]||0
const F=['find','pagination','columnGroups','totalRow','fillHandle','contextMenuStandard','trackChanges','treeData','headerFilters','spanRows','conditionalFormat','pinnedTopRows','newRow','rangeDecorations','rowEdit']
const snap=(page)=>page.evaluate(()=>{const c=document.querySelector('.ssg-root').cloneNode(true);const w=document.createTreeWalker(c,NodeFilter.SHOW_COMMENT);const cs=[];while(w.nextNode())cs.push(w.currentNode);cs.forEach(x=>x.remove());return c.outerHTML.replace(/(id|aria-[a-z]+|for)="[^"]*(cl-|_|:|ssg-)[^"]*"/g,'$1="X"').replace(/ (data-_?hk|data-ssg-enter|data-ssg-reused)="[^"]*"/g,'').replace(/></g,'>\n<')})
const res={}
for(const f of F){const out={}
 for(const [n,p] of [['full',5615],['lazy',5616]]){
  const ctx=await b.newContext({viewport:{width:1500,height:900},reducedMotion:'reduce'});const page=await ctx.newPage();const logs=[];page.on('console',m=>logs.push(m.type()+' '+m.text().slice(0,200)));page.on('pageerror',e=>logs.push('PE '+e.message.slice(0,300)))
  await page.goto(`http://localhost:${p}/?native=1`);await page.waitForSelector('.ssg-body-row[data-row-key]')
  const html=await (await fetch(`http://localhost:${p}/`)).text()
  if(D)await page.route(/\.js$/,async r=>{await L.sleep(D);await r.continue()})
  const cell=(k,c)=>page.locator(`.ssg-body-row[data-row-key="${k}"] [data-ssg-col-key="${c}"]`).first()
  await cell(2,'name').click();await page.keyboard.type('編集A');await page.keyboard.press('Enter');await L.sleep(100)
  await cell(4,'qty').click();await page.keyboard.down('Shift');await cell(6,'price').click();await page.keyboard.up('Shift')
  await page.evaluate(()=>{window.__log.length=0})
  await page.locator(`input[data-feature=${f}]`).click()
  let edDuring=null
  if(D){await L.sleep(200);edDuring=await page.evaluate(()=>({busy:document.querySelector('[role=grid]')?.getAttribute('aria-busy'),ld:!!document.querySelector('.ssg-root--loading')}))}
  await L.sleep(D*2+900)
  const st=await page.evaluate(()=>{const g=window.__app.grid();const s=g.getState();return JSON.stringify({a:g.getActiveCell(),sel:g.getSelection(),scr:g.getScrollPosition(),undo:g.canUndo(),s,row2:window.__app.getRows()[1].name,log:window.__log.map(l=>l.kind+JSON.stringify(l.detail))})})
  await page.mouse.move(5,5);await L.sleep(200)
  const dom=await snap(page)
  // 元に戻す → 外す
  await page.evaluate(()=>window.__app.grid().focus());await page.keyboard.press('Control+z');await L.sleep(400)
  const undone=await page.evaluate(()=>window.__app.getRows()[1].name)
  await page.locator(`input[data-feature=${f}]`).click();await L.sleep(500);await page.mouse.move(5,5);await L.sleep(200)
  const off=await snap(page)
  out[n]={st,dom,undone,off,logs:logs.join('\n'),edDuring};await ctx.close()}
 fs.writeFileSync(`out/add.${f}.full.html`,out.full.dom);fs.writeFileSync(`out/add.${f}.lazy.html`,out.lazy.dom);fs.writeFileSync(`out/off.${f}.full.html`,out.full.off);fs.writeFileSync(`out/off.${f}.lazy.html`,out.lazy.off)
 console.log(f,'state',out.full.st===out.lazy.st?'同':'違 '+out.full.st+'\n     '+out.lazy.st,'dom',out.full.dom===out.lazy.dom?'同':'違','undo',out.full.undone,out.lazy.undone,'off',out.full.off===out.lazy.off?'同':'違','logs',out.full.logs||'-',out.lazy.logs||'-',D?JSON.stringify(out.lazy.edDuring):'')
}
await b.close()})()
