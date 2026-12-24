const T=require('./lz.cjs')
;(async()=>{for(const lag of [0,150])for(const v of ['full','lazy']){const o={before:p=>p.route(/assets\/(?!index)[^/]*\.js/,async r=>{await new Promise(x=>setTimeout(x,lag));r.continue()})};
 await T(v,'case=Feed',async p=>{await p.waitForTimeout(2200);return p.evaluate(()=>({log:window.log,数:window.names()}))},o)
 await T(v,'case=Follow',async p=>{await p.waitForTimeout(1500);return p.evaluate(()=>window.ref.current.isAtBottom())},o)
 await T(v,'case=Dom',async p=>{await p.waitForTimeout(2000);return p.evaluate(()=>window.log)},o)}})()
