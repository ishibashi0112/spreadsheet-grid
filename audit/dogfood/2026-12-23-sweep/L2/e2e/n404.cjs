const {launch,sleep}=require('./lib.cjs');const B='http://127.0.0.1:5618';
(async()=>{const b=await launch()
const q=()=>({root:document.querySelectorAll('.ssg-root').length,rows:document.querySelectorAll('.ssg-body-row').length,skel:document.querySelectorAll('[class*=skeleton]').length,pager:document.querySelectorAll('[class*=pager]').length,tree:document.querySelectorAll('.ssg-tree-toggle').length,total:document.querySelectorAll('[class*=total-row]').length,groups:document.querySelectorAll('.ssg-col-group-cell').length})
const S=async p=>JSON.stringify(await p.evaluate(q))
// 後読みのチャンクの名前を集める
const late=async path=>{const c=await b.newContext();const p=await c.newPage();const all=[];p.on('request',r=>{if(/\.js(\?|$)/.test(r.url()))all.push(new URL(r.url()).pathname)});const r=await p.goto(B+path);const h=await r.text();await sleep(2500);await c.close();return all.filter(u=>!h.includes(u.replace('/_next/','')))}
const L=new Set(await late('/features'));const plain=new Set(await late('/plain'));for(const u of plain)L.delete(u)
for(const x of ['/','/plain','/orders','/features','/features2','/add-later']){const h=await (await fetch(B+x)).text();for(const u of [...L])if(h.includes(u.replace('/_next/','')))L.delete(u)}
console.log('後読み',L.size,[...L].slice(0,3).join(' '))
const mk=async()=>{const c=await b.newContext({viewport:{width:1200,height:900}});const p=await c.newPage();const s={block:true,hits:0,logs:[]};p.on('console',m=>{if(/error|warn/.test(m.type()))s.logs.push(`[${m.type()}] ${m.text().slice(0,230)}`)});p.on('pageerror',e=>s.logs.push('PE '+e.message.slice(0,200)));p.on('framenavigated',f=>{if(f===p.mainFrame())s.nav=(s.nav||0)+1})
 await p.route('**/*.js*',r=>{if(s.block&&L.has(new URL(r.request().url()).pathname)){s.hits++;return r.fulfill({status:404,contentType:'text/html',body:'404'})}return r.continue()});return [c,p,s]}
{const [c,p,s]=await mk();await p.goto(B+'/features');await sleep(2500);console.log('A 直接開く hits',s.hits,await S(p),'\n  ',JSON.stringify([...new Set(s.logs.splice(0))]));await p.screenshot({path:'out/n404.features.png',fullPage:true})
 s.block=false;await p.click('#nav-plain');await sleep(1200);await p.click('#nav-features');await sleep(2500);console.log('A2 直った後に遷移して戻る',await S(p),'\n  ',JSON.stringify([...new Set(s.logs.splice(0))]));await c.close()}
{const [c,p,s]=await mk();await p.goto(B+'/plain');await sleep(1200);await p.click('#nav-features');await sleep(2500);console.log('B 遷移して開く hits',s.hits,await S(p),'nav',s.nav,'\n  ',JSON.stringify([...new Set(s.logs.splice(0))]));await c.close()}
{const [c,p,s]=await mk();await p.goto(B+'/add-later');await sleep(1200);await p.locator('.ssg-body-row [data-ssg-col-key="name"]').first().dblclick();await p.keyboard.type('x');await p.keyboard.press('Enter');
 await p.check('[data-toggle=pagination]');await sleep(1200);console.log('C 途中で足す hits',s.hits,await S(p),'busy',await p.locator('[aria-busy=true]').count(),JSON.stringify([...new Set(s.logs.splice(0))]))
 s.block=false;await p.uncheck('[data-toggle=pagination]');await sleep(300);await p.check('[data-toggle=pagination]');await sleep(1500);console.log('C2 直った後に prop を付け直す',await S(p),JSON.stringify(s.logs.splice(0)))
 await p.hover('#nav-features');await p.check('[data-toggle=totalRow]');await sleep(1500);console.log('C3 別の機能を足す',await S(p));await c.close()}
await b.close()})()
