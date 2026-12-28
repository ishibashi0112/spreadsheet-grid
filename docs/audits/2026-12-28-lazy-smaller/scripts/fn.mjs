import {createRequire} from 'node:module';import http from 'node:http';import fs from 'node:fs';
const {chromium}=createRequire('/tmp/')('playwright');let gate=false;const held=[];
const srv=http.createServer((q,r)=>{const p='/tmp/lz/app'+q.url.split('?')[0];const go=()=>{try{const b=fs.readFileSync(p.endsWith('/')?p+'index.html':p);r.setHeader('content-type',p.endsWith('.js')?'text/javascript':p.endsWith('.css')?'text/css':'text/html');r.end(b)}catch{r.statusCode=404;r.end()}};go()}).listen(5198);
const br=await chromium.launch();
for(const early of [false,true]){const pg=await br.newPage({viewport:{width:1200,height:800}});const errs=[];pg.on('pageerror',e=>errs.push(e.message));pg.on('console',m=>m.type()==='error'&&errs.push(m.text()));
 let release;const hold=new Promise(r=>release=r);if(early){await pg.route('**/*.js',async rt=>{const u=rt.request().url();if(rt.request().frame()&&!(await pg.evaluate(()=>!document.querySelector('.ssg-body-cell')).catch(()=>true)))await hold;await rt.continue()})}
 await pg.goto(`http://localhost:5198/${process.argv[2]}/?n=1000`);await pg.waitForSelector('.ssg-body-cell');if(!early)await pg.waitForTimeout(800);
 const ic=await pg.locator('.ssg-header-row .ssg-icon-btn').evaluateAll(e=>e.slice(0,4).map(x=>x.getAttribute('aria-label')||x.title));console.log(early?'届く前':'届いた後','見出しのボタン',ic);
 const T=async(n,f)=>{try{console.log(' ',n,await f())}catch(e){console.log(' ',n,'NG',e.message.split('\n')[0])}};
 const cell=(r,c)=>pg.locator('.ssg-body-cell').filter({hasText:new RegExp('^'+r+'$')}).first();
 pg.setDefaultTimeout(3000);
 await T('列メニューを押す',async()=>{await pg.locator('.ssg-header-cell').filter({hasText:'名前'}).hover();await pg.waitForTimeout(100);const b=pg.locator('[aria-label="名前 の列メニュー"]').first();const bb=await b.boundingBox();console.log(JSON.stringify(bb));await pg.mouse.click(bb.x+bb.width/2,bb.y+bb.height/2);await pg.waitForTimeout(300);const a=await pg.getByRole('menuitem').count();if(early){release();await pg.waitForTimeout(1000)}return a+' → '+await pg.getByRole('menuitem').count()+'項目'});
 await T('打って絞る',async()=>{await pg.getByRole('menuitem',{name:/フィルター/}).first().click();await pg.waitForTimeout(400);await pg.keyboard.type('品目 99');await pg.keyboard.press('Enter');await pg.waitForTimeout(600);const n=await pg.locator('.ssg-bar--bottom').innerText();await pg.keyboard.press('Escape');return n.replace(/\n/g,' ')});
 await T('Ctrl+D',async()=>{await cell('品目 99').click();await pg.keyboard.press('Shift+ArrowDown');await pg.keyboard.press('Control+d');await pg.waitForTimeout(300);return pg.evaluate(()=>rows[990].name)});
 await T('列のメニュー',async()=>{await pg.keyboard.press('Alt+ArrowDown');await pg.waitForTimeout(400);const n=await pg.getByRole('menuitem').count();await pg.keyboard.press('Escape');return n+'項目'});
 await T('列の並べ替え',async()=>{const b=await pg.locator('.ssg-header-grip').first().boundingBox();if(!b)return 'grip 無し';await pg.locator('.ssg-header-cell').nth(0).hover();await pg.mouse.move(b.x+3,b.y+5);await pg.mouse.down();await pg.mouse.move(b.x+200,b.y+5,{steps:6});await pg.mouse.up();await pg.waitForTimeout(400);return pg.evaluate(()=>cols.slice(0,3).map(c=>c.key).join())});
 await T('範囲の集計',async()=>{const b=await pg.locator('.ssg-bar--bottom').innerText();return b.replace(/\n/g,' ').slice(-60)});
 console.log('  エラー',errs);await pg.close()}
await br.close();srv.close();
