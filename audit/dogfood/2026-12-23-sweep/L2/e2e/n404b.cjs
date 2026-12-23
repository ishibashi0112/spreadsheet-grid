const {launch,sleep}=require('./lib.cjs');
(async()=>{const b=await launch();for(const [port,block] of [[5618,false],[5617,false]]){const c=await b.newContext({viewport:{width:1200,height:900}});const p=await c.newPage();const logs=[];p.on('console',m=>logs.push(`[${m.type()}] ${m.text().slice(0,300)}`));p.on('pageerror',e=>logs.push('PE '+(e.stack||e.message).slice(0,500)));p.on('response',r=>{if(r.status()>=400)logs.push(r.status()+' '+r.url())})
await p.goto(`http://127.0.0.1:${port}/features`);await sleep(2500);await p.click('#nav-plain');await sleep(2000);console.log(port,p.url(),await p.locator('body').innerText().then(t=>t.slice(0,150)),JSON.stringify(logs));await c.close()}
await b.close()})()
