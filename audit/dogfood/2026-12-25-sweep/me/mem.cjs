const { chromium } = require('playwright'); const http=require('http'),fs=require('fs'),path=require('path');
const [,,fw,secs]=process.argv; const root='/tmp/audit28/me/mem'+(fw==='react'?'r':'s');
const T={'.js':'text/javascript','.css':'text/css','.html':'text/html'};
const srv=http.createServer((q,r)=>{let p=path.join(root,q.url.split('?')[0]);if(p.endsWith('/'))p+='index.html';fs.readFile(p,(e,b)=>{if(e){r.writeHead(404);return r.end()}r.writeHead(200,{'content-type':T[path.extname(p)]||'application/octet-stream'});r.end(b)})}).listen(0);
(async()=>{const url='http://localhost:'+srv.address().port+'/'; const b=await chromium.launch();const c=await b.newContext({viewport:{width:1100,height:700},permissions:['clipboard-read','clipboard-write']});const p=await c.newPage();p.setDefaultTimeout(8000);const errs=[];p.on('pageerror',e=>errs.push(String(e).slice(0,200)));
await p.goto(url+(fw==='react'?'':'?m=signal&n=5000'));
if(fw==='react'){await p.waitForFunction(()=>window.ready);await p.evaluate(()=>mountGrid({rows:mk(5000),columns:ck(12).map(c=>({...c,sortable:true,filterable:true})),rowKeyGetter:rk,trackChanges:{rows:true},enableContextMenu:'standard',height:500,fillHandle:true,find:true,enableColumnFilter:true,enableSorting:true,rowHeaders:true}))}
else await p.evaluate(()=>T.setProps({fillHandle:true,find:true,enableColumnFilter:true,enableSorting:true}));
await p.waitForSelector('.ssg-body-row[data-row-key]');
const cdp=await c.newCDPSession(p);await cdp.send('HeapProfiler.enable');
const smp=async()=>{for(let i=0;i<3;i++){await cdp.send('HeapProfiler.collectGarbage');await p.waitForTimeout(100)}const h=await cdp.send('Runtime.getHeapUsage');const d=await cdp.send('Memory.getDOMCounters');return {MB:+(h.usedSize/1e6).toFixed(1),nodes:d.nodes,lis:d.jsEventListeners}};
const grid=f=>p.evaluate(`(()=>{const g=${fw==='react'?'G.ref.current':'T.grid'};${fw==='react'?'G.log.length=0':'T.log.length=0;T.ch.length=0'};${f}})()`);
const vis=i=>p.locator('.ssg-body-row[data-row-key] .ssg-body-cell[data-ssg-col-key]:not([data-ssg-col-key=c1])').nth(i);
const t0=Date.now();let n=0,next=0;const out=[];
const ops=[async()=>{const o=await p.locator('.ssg-root').boundingBox();await p.mouse.move(o.x+300,o.y+250);for(let i=0;i<8;i++){await p.mouse.wheel(i%3?0:200,700);await p.waitForTimeout(16)}await p.mouse.wheel(-3000,-4000);await p.waitForTimeout(60)},
async()=>{await vis(9).click();await p.keyboard.type('m'+n);await p.keyboard.press('Enter');await p.keyboard.press('Control+z');await p.keyboard.press('Control+y')},
async()=>{await vis(20).click();await p.keyboard.press('Control+c');await p.keyboard.press('ArrowDown');await p.keyboard.press('Control+v');await p.keyboard.press('Control+z')},
async()=>{await vis(12).click({button:'right'});await p.locator('[role=menuitem]').first().waitFor();await p.keyboard.press('Escape')},
async()=>{await grid(`g.applyState({sort:[{columnKey:'${fw==='react'?'c0':'name'}',direction:'${'asc'}'}]})`);await p.waitForTimeout(40);await grid('g.applyState({sort:[]})');await grid(`g.applyState({filters:{globalText:'${n%50}',columnFilters:{}}})`);await p.waitForTimeout(220);await grid("g.applyState({filters:{globalText:'',columnFilters:{}}})");await p.waitForTimeout(220)},
async()=>{await vis(9).click();await p.keyboard.press('Control+f');await p.keyboard.type('1'+n%9);await p.waitForTimeout(60);await p.keyboard.press('Escape')},
async()=>{const id=await p.evaluate(()=>[...document.querySelectorAll('.ssg-body-row[data-row-key]')][3].dataset.rowKey);await grid(`g.deleteRows([${fw==='react'?JSON.stringify(id):id}]);`);await p.waitForTimeout(20);await grid('g.undo()')}];
let fail={};
while((Date.now()-t0)/1000<+secs){for(const[i,o]of ops.entries())try{await o()}catch(e){fail[i]=(fail[i]||0)+1;if(fail[i]===1)console.log('op',i,String(e.message).split('\n')[0]);await p.keyboard.press('Escape')}
n++;if(Date.now()>=t0+next*1000){next+=+secs/8;out.push({s:Math.round((Date.now()-t0)/1000),n,...await smp()})}}
out.push({s:secs,n,...await smp()});console.log(fw);for(const o of out)console.log(JSON.stringify(o));console.log('失敗',JSON.stringify(fail),errs.slice(0,5));await b.close();process.exit(0)})();