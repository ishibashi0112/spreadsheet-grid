// browser.close の前に通知の記録を書き出す(-r で読む)
const pw=require('playwright'),fs=require('fs'),path=require('path')
const orig=pw.chromium.launch.bind(pw.chromium)
pw.chromium.launch=async(...a)=>{const b=await orig(...a);const close=b.close.bind(b);b.close=async()=>{try{const out=[];for(const c of b.contexts())for(const p of c.pages())out.push(...(await p.evaluate(()=>window.__cb??[]).catch(()=>[])));fs.writeFileSync(path.basename(process.argv[1],'.cjs')+(process.argv.length>2?'-'+process.argv.slice(2).join('-').replace(/[^A-Za-z0-9-]/g,'_'):'')+'.cb',out.join('\n'))}catch{}return close()};return b}
