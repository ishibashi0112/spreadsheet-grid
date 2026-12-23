const {chromium}=require('playwright')
;(async()=>{for(const [n,re] of [['変更の追跡だけ失敗',/assets\/changeTracking-/],['行の編集と検査だけ失敗',/assets\/rowEdit-/],['新版デプロイで古いチャンクがすべて 404',/assets\/(?!index)[^/]*\.js/]]){const b=await chromium.launch();const p=await (await b.newContext({viewport:{width:1280,height:800}})).newPage();const e=[];p.on('console',m=>m.type()=='error'&&e.push(m.text().slice(0,140)));p.on('pageerror',x=>e.push('PE '+x))
await p.route(re,r=>r.fulfill({status:404,body:'x'}));await p.goto('http://127.0.0.1:5601/P1-lazy/');await p.waitForTimeout(2500);
const cells=await p.evaluate(()=>{const h=[...document.querySelectorAll('[role=columnheader]')].map(x=>x.textContent);return h});
await p.screenshot({path:'shots/p1fail-'+re.source.replace(/\W/g,'').slice(0,16)+'.png'});console.log(n,'| 見出し',cells.join('/').slice(0,200),'\n  ',[...new Set(e)].slice(0,4).join('\n   '));await b.close()}})()
