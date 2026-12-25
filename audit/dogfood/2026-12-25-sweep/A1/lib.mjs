import { createRequire } from 'module';
const require=createRequire('/usr/lib/node_modules/');
let pw;try{pw=require('playwright')}catch{pw=createRequire(import.meta.url)('playwright')}
export const URL=process.env.URL||'http://localhost:5380/';
let browser;
export async function br(){return browser??=await pw.chromium.launch({args:['--enable-precise-memory-info','--js-flags=--expose-gc']})}
export const list=[];
export const T=(name,fn,o={})=>list.push({name,fn,...o});
export async function runAll(filter){
  const re=filter?new RegExp(filter):null;
  for(const t of list){ if(re&&!re.test(t.name))continue;
    let b=await br();const ctx=await b.newContext({viewport:{width:1000,height:700},permissions:['clipboard-read','clipboard-write'],...(t.ctx||{})});const page=await ctx.newPage();
    const errs=new Map();const add=(k,s)=>{s=k+': '+s.replace(/\s+/g,' ').slice(0,260);errs.set(s,(errs.get(s)||0)+1)};
    page.on('pageerror',e=>add('PAGEERR',String(e.message)+' '+(e.stack||'').split('\n').slice(1,3).join('|')));
    page.on('console',m=>{if(m.type()==='error')add('cerr',m.text());else if(m.type()==='warning')add('cwarn',m.text())});
    page.on('crash',()=>add('PAGECRASH','tab crashed'));
    const t0=Date.now();let res,st='ok';
    const lim=t.timeout||40000;page.setDefaultTimeout(lim);
    try{ if(t.pre)await t.pre(page,ctx);
      await page.goto(URL);await page.waitForFunction(()=>window.ready);
      const r=await Promise.race([t.fn(page,ctx),new Promise((_,j)=>setTimeout(()=>j(new Error('TIMEOUT '+lim)),lim))]);res=r;
    }catch(e){st='EXC '+String(e.message).slice(0,500)}
    const fin=await Promise.race([page.evaluate(async()=>{await wait(100);return{crash:window.__crash,crashed:!!document.querySelector('#CRASHED'),long:Math.round(window.__long),grids:document.querySelectorAll('.ssg-root').length,cells:document.querySelectorAll('.ssg-body-cell').length,heap:Math.round(performance.memory.usedJSHeapSize/1e6)}}).catch(e=>({evalFail:String(e.message).slice(0,100)})),new Promise(r=>setTimeout(()=>r({HUNG:true}),8000))]);
    console.log(`\n### ${t.name} [${st}] ${Date.now()-t0}ms ${JSON.stringify(fin)}`);
    if(res!==undefined)console.log('  =>',JSON.stringify(res,(k,v)=>typeof v==="bigint"?v+"n":v)?.slice(0,t.max||1500));
    let k=0;for(const [s,c] of errs){if(k++>(t.nerr||8)){console.log('  ...'+errs.size);break}console.log(`  x${c} ${s}`)}
    if(fin.HUNG){await Promise.race([b.close(),new Promise(r=>setTimeout(r,3000))]);browser=null}else await ctx.close().catch(()=>{});
  }
  if(browser)await browser.close();process.exit(0);
}
export const cell=(page,r,c)=>page.locator(`[data-row-key="${typeof r==='number'?'r'+r:r}"] [data-ssg-col-key="${typeof c==='number'?'c'+c:c}"]`).first();
// 生きているか: セルを押して打つと、そのセルに値が入り、Ctrl+Z で戻る
export async function probe(page,r=0,c=0,txt='zz'){
  const o={};try{await cell(page,r,c).click({timeout:4000});await page.keyboard.type(txt);await page.keyboard.press('Enter');await page.waitForTimeout(80);
  o.v=await page.evaluate(([r,c])=>{const k=typeof r==='number'?'r'+r:r;const x=(G.rows()||[]).find(q=>q&&q.id===k);return x?.[typeof c==='number'?'c'+c:c]},[r,c]);
  await page.keyboard.press('Control+z');await page.waitForTimeout(80);
  o.back=await page.evaluate(([r,c])=>{const k=typeof r==='number'?'r'+r:r;const x=(G.rows()||[]).find(q=>q&&q.id===k);return x?.[typeof c==='number'?'c'+c:c]},[r,c]);
  }catch(e){o.err=String(e.message).slice(0,160)}return o}
export const snap=page=>page.evaluate(()=>{const g=G;const s=g.el.querySelector('[role=grid],[role=treegrid]');return{rows:g.rows()?.length,cells:g.el.querySelectorAll('.ssg-body-cell').length,sum:g.el.querySelector('.ssg-bar--top')?.textContent.slice(0,60)}});