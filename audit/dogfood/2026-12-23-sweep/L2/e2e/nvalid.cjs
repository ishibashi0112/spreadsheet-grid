const {launch,sleep}=require('./lib.cjs');const B='http://127.0.0.1:5618';(async()=>{const b=await launch();const h=await (await fetch(B+'/valid')).text();const L=new Set();
for(const ng of [false,true]){const c=await b.newContext();const p=await c.newPage();const E=[];p.on('console',m=>m.type()=='error'&&E.push(m.text().slice(0,110)));
await p.route('**/*.js*',r=>{const u=new URL(r.request().url()).pathname.replace('/_next/','');if(!h.includes(u)&&ng&&L.has(u))return r.fulfill({status:404,body:''});if(!h.includes(u)&&!ng)L.add(u);return r.continue()})
await p.goto(B+'/valid');await p.locator('.ssg-body-row[data-row-key="2"]').first().waitFor();await sleep(1200)
const cell=k=>p.locator(`.ssg-body-row[data-row-key="${k}"] [data-ssg-col-key="name"]`).first()
await cell(2).click();await p.keyboard.press('Delete');await sleep(200);await cell(4).dblclick();await p.keyboard.press('Control+A');await p.keyboard.type('直した');await p.keyboard.press('Enter');await sleep(300);await p.click('#save');await sleep(200)
console.log(ng?'404':'ok',await p.locator('#out').innerText(),JSON.stringify([...new Set(E)]));await c.close()}await b.close()})()
