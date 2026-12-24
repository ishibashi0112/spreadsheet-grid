const L=require('./lib.cjs');const zlib=require('zlib');(async()=>{
for(const path of ['/plain','/orders','/features','/add-later'])for(const [n,p] of [['full',5617],['lazy',5618]]){
 const html=await (await fetch(`http://localhost:${p}${path}`)).text();const body=html.split('<script')[0]+html.replace(/<script[\s\S]*?<\/script>/g,'')
 const h=html.replace(/<script[\s\S]*?<\/script>/g,'')
 console.log(path,n,'html',html.length,'ssg-root',(h.match(/class="ssg-root[ "]/g)||[]).length,'loading',(h.match(/ssg-root--loading/g)||[]).length,'データ行',(h.match(/data-row-key=/g)||[]).length,'セル',(h.match(/data-ssg-col-key=/g)||[]).length,'品目の文字',(h.match(/品目 \d+/g)||[]).length,'件数',(h.match(/[\d,]+ 行/g)||[]).slice(0,3).join(),'見出し',(h.match(/role="columnheader"/g)||[]).length)
}})()
