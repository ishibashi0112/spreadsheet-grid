const {chromium}=require('playwright');const fs=require('fs')
const src=fs.readFileSync(__dirname+'/net.cjs','utf8');const init=eval('('+src.match(/const init=([\s\S]*?)\n;\(async/)[1]+')')
;(async()=>{const O={};for(let r=0;r<4;r++)for(const a of ['P1','P4','OV1','P3'])for(const v of r%2?['lazy','full']:['full','lazy']){const b=await chromium.launch();const p=await (await b.newContext({viewport:{width:1280,height:800}})).newPage();await p.addInitScript(init);const u=`http://127.0.0.1:5601/${a}-${v}/${a=='P3'?'?rows=50000':''}`
await p.goto(u);await p.waitForFunction(()=>window.__t.row);await p.waitForTimeout(1500);await p.reload();await p.waitForFunction(()=>window.__t.row);const t=await p.evaluate(()=>window.__t);(O[a+' '+v]??=[]).push([t.ph??0,t.grid,t.row].map(Math.round).join('/'));await b.close()}
console.log('2 回目の表示(キャッシュ済み) 骨組み/表/行');for(const k in O)console.log(k,O[k].join('  '))})()
