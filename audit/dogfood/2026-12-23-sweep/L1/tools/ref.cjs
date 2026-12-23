const T=require('./lz.cjs')
;(async()=>{for(const v of ['full','lazy']){
 await T(v,'case=RefBang',async p=>{await p.waitForTimeout(1500);return p.evaluate(()=>({落ちた:document.querySelector('#crashed')?.textContent||null,表:!!document.querySelector('.ssg-root')}))})
 for(const cs of ['RefOpt','RefFn'])await T(v,'case='+cs,async p=>{await p.waitForTimeout(1500);return p.evaluate(()=>({log:window.log,active:document.querySelector('[aria-selected=true]')?.textContent??null,focus:document.activeElement.className||document.activeElement.nodeName,先頭:document.querySelector('.ssg-root [data-row-key]')?.textContent}))})
 await T(v,'case=Init',async p=>{await T.ready(p);await p.waitForTimeout(500);return p.evaluate(()=>({log:window.log,state:window.ref.current.getState(),page:window.ref.current.getPageInfo()}))})
 await T(v,'case=Save',async p=>{await T.ready(p);await p.waitForTimeout(500);await p.click('#off');await p.waitForTimeout(200);return p.evaluate(()=>window.log)})
 await T(v,'case=Live',async p=>{await p.waitForTimeout(2500);return p.evaluate(()=>({行:document.querySelector('.ssg-root').textContent.match(/行[^A-Za-z]{0,20}/)?.[0],n:document.querySelectorAll('[data-row-key]').length}))})
 await T(v,'case=Five',async p=>{await p.waitForTimeout(2500);return p.evaluate(()=>[...document.querySelectorAll('.ssg-root')].map(r=>[!!r.closest('[inert]'),r.querySelectorAll('[data-row-key]').length]))})
}})()
