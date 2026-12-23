const {chromium}=require('playwright')
;(async()=>{for(const [n,re,val] of [['正常 7',null,'7'],['正常 0',null,'0'],['変更の追跡だけ失敗',/assets\/changeTracking-/,'7'],['行の編集と検査だけ失敗',/assets\/rowEdit-/,'0']]){const b=await chromium.launch();const p=await (await b.newContext({viewport:{width:1500,height:900}})).newPage();const e=[];p.on('pageerror',x=>e.push('PE '+x))
if(re)await p.route(re,r=>r.fulfill({status:404,body:'x'}));await p.goto('http://127.0.0.1:5601/P1-lazy/');await p.waitForTimeout(2500);
const before=await p.evaluate(()=>{const g=window.__app.main();const r=3,c=g.getColIndex('qty');g.scrollToCell(r,c);g.selectCell(r,c);g.focus();return[g.getRowKey(r),g.getRow(g.getRowKey(r)).qty]})
await p.keyboard.type(val);await p.keyboard.press('Enter');await p.waitForTimeout(200);await p.evaluate(()=>window.__app.main().stopRowEdit());await p.waitForTimeout(300)
const dis=await p.getByTestId('save').first().isDisabled();if(!dis)await p.getByTestId('save').first().click();await p.waitForTimeout(1800)
const out=await p.evaluate(k=>({いまの数量:window.__app.main().getRow(k).qty,未保存:document.querySelector('[data-testid=summary]').textContent}),before[0])
const txt=await p.evaluate(()=>document.body.innerText.split('\n').filter(l=>/保存を送信|保存しました|保存する変更|検査が通らない|保存に失敗/.test(l)))
console.log(n,JSON.stringify(before),JSON.stringify(out),'保存ボタン',dis?'押せない':'押した',txt,e);await p.screenshot({path:'shots/p1f2-'+(re?re.source.slice(8,20):'ok')+'.png'});await b.close()}})()
