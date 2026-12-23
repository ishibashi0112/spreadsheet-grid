const {chromium}=require('playwright')
module.exports=async(v,qs,fn,o={})=>{const b=await chromium.launch();const c=await b.newContext({ignoreHTTPSErrors:true,viewport:{width:900,height:600},...(o.ctx||{})});const p=await c.newPage();const err=[];p.on('pageerror',e=>err.push('PE '+String(e).slice(0,160)));p.on('console',m=>['error','warning'].includes(m.type())&&err.push(m.type()+' '+m.text().slice(0,260)))
 if(o.before)await o.before(p,c);await p.goto((o.base||`http://127.0.0.1:5601/LZ-${v}/`)+'?'+qs);let r;try{r=await fn(p,c,err)}catch(e){r='台本の例外 '+String(e).split('\n')[0]}
 console.log(`[${v}] ${qs}`,typeof r=='string'?r:JSON.stringify(r),err.length?'\n   console: '+[...new Set(err)].join('\n            '):'');await b.close();return r}
module.exports.ready=(p)=>p.waitForFunction(()=>[...document.querySelectorAll('.ssg-root')].some(r=>!r.closest('[inert]')&&r.querySelector('[data-row-key]')),null,{timeout:15000})
