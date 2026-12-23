const T=require('./lz.cjs')
;(async()=>{
 // (a) 1 回だけ失敗 → 表を作り直したら読み直すか。vite:preloadError が出るか
 let n=0
 await T('lazy','case=Tab',async p=>{await p.evaluate(()=>{window.pe=0;addEventListener('vite:preloadError',()=>window.pe++)});await p.click('#t1');await p.waitForTimeout(700);const g=()=>p.evaluate(()=>({handle:document.querySelectorAll('.ssg-fill-handle,[class*=fill-handle]').length,pe:window.pe}));await p.locator('.ssg-root [data-row-key] >> nth=1').click().catch(()=>{});await p.locator('text=品目 3').first().click();const a=await g();await p.click('#t0');await p.click('#t1');await p.waitForTimeout(700);await p.locator('text=品目 3').first().click();return {一回目:a,二回目:await g(),要求:n}},{before:p=>p.route(/fillHandle-/,r=>{n++;n<=2?r.abort():r.continue()})})
 // (b) 一方が早く失敗、一方が遅い
 await T('lazy','case=Tab',async p=>{await p.click('#t1');const s=[];for(let i=0;i<14;i++){await p.waitForTimeout(200);s.push(await p.evaluate(()=>{const r=document.querySelector('.ssg-root');return r?(r.closest('[inert]')?'骨':(r.getAttribute('aria-busy')||r.querySelector('[aria-busy=true]')?'表(busy)':'表')):'-'}))}
  await p.locator('text=品目 3').first().click();await p.keyboard.press('Control+f');await p.waitForTimeout(300);return {s,find:await p.locator('.ssg-find-bar').count()}},{before:async p=>{await p.route(/fillHandle-/,r=>r.abort());await p.route(/find-/,async r=>{await new Promise(x=>setTimeout(x,1500));r.continue()})}})
 // (c) オフライン
 await T('lazy','case=Tab',async(p,c)=>{await c.setOffline(true);await p.click('#t1');await p.waitForTimeout(800);const a=await p.evaluate(()=>document.querySelectorAll('[data-row-key]').length);await c.setOffline(false);await p.click('#t0');await p.click('#t1');await p.waitForTimeout(800);await p.locator('text=品目 3').first().click();await p.keyboard.press('Control+f');await p.waitForTimeout(300);return{行:a,戻ったあとのfind:await p.locator('.ssg-find-bar').count()}})
})()
