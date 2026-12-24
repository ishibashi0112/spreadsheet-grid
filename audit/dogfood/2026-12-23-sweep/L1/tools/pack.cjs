const T=require('./lz.cjs')
const trace=p=>p.addInitScript(()=>{window.S=[];addEventListener('securitypolicyviolation',e=>S.push('CSP違反 '+e.violatedDirective+' '+e.blockedURI));const f=()=>{const r=document.querySelector('.ssg-root');const s=r?(r.closest('[inert]')?'骨':'表'):'無';const l=window.S.at(-1);if(!l||l[0]!==s)window.S.push([s,1]);else l[1]++;requestAnimationFrame(f)};requestAnimationFrame(f)})
const use=async p=>{await T.ready(p);await p.waitForTimeout(400);await p.locator('text=品目 3').first().click();await p.keyboard.press('Control+f');await p.waitForTimeout(400);return {S:await p.evaluate(()=>window.S.slice(0,6)),find:await p.locator('.ssg-find-bar').count(),js:await p.evaluate(()=>performance.getEntriesByType('resource').filter(e=>/js$/.test(e.name)).length)}}
;(async()=>{
 for(const [v,base] of [['full1','http://127.0.0.1:5601/LZ-full1/'],['lazy1','http://127.0.0.1:5601/LZ-lazy1/'],['CSP full','http://127.0.0.1:5603/LZ-full/'],['CSP lazy','http://127.0.0.1:5603/LZ-lazy/'],['iife full','http://127.0.0.1:5601/lib-iife-full/'],['iife lazy','http://127.0.0.1:5601/lib-iife-lazy/']])
 await T(v,'case=RefOpt',use,{base,before:trace})})()
