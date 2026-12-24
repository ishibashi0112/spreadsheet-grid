const T=require('./lz.cjs')
const dlg=async p=>{await T.ready(p);await p.click('#dlg');await p.waitForTimeout(60);const a=await p.evaluate(()=>document.activeElement.id||document.activeElement.className||document.activeElement.nodeName);await p.waitForTimeout(1200);const b=await p.evaluate(()=>document.activeElement.id||document.activeElement.className||document.activeElement.nodeName);await p.locator('dialog').getByText('品目 2',{exact:true}).first().click({button:'right'});await p.waitForTimeout(400);const m=await p.locator('[role=menu]').count();await p.keyboard.press('Escape');await p.waitForTimeout(200);const o1=await p.locator('dialog[open]').count();await p.keyboard.press('Escape');await p.waitForTimeout(200);return{開いた直後のfocus:a,後:b,menu:m,menuのEsc後:o1,次のEsc後:await p.locator('dialog[open]').count()}}
;(async()=>{const dev='http://127.0.0.1:5604/',r18='http://127.0.0.1:5601/LZ-r18/'
 for(const [v,base] of [['full',''],['lazy',''],['dev lazy',dev],['React18 lazy',r18]]){const o=base?{base}:{};
 await T(v,'case=Tab',dlg,o)
 if(base){let nav=0;await T(v,'case=RefBang',async p=>{await p.waitForTimeout(3000);return p.evaluate(()=>document.querySelector('#crashed')?.textContent??'落ちない')},o)
 await T(v,'case=RefFn',async p=>{p.on('framenavigated',()=>nav++);await p.waitForTimeout(2500);return p.evaluate(()=>({log:window.log,active:document.querySelector('[aria-selected=true]')?.textContent??null}))},o)
 await T(v,'case=Feed',async p=>{await p.waitForTimeout(3000);return p.evaluate(()=>window.names())},o)
 await T(v,'case=Five',async p=>{await p.waitForTimeout(3000);return p.evaluate(()=>[...document.querySelectorAll('.ssg-root')].map(r=>[!!r.closest('[inert]'),r.querySelectorAll('[data-row-key]').length]))},o);console.log('再読み込み',nav)}}})()
