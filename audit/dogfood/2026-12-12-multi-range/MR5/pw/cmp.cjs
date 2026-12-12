const a=require(process.argv[2]), b=require(process.argv[3]);
const keys=['ranges','bar','sel','changes','clip1','clip2','clip3','notice3','notice4','notice5','overlays','myBar'];
let diff=0
for(let i=0;i<Math.max(a.steps.length,b.steps.length);i++){const x=a.steps[i]||{},y=b.steps[i]||{};for(const k of keys){const s1=JSON.stringify(k==='overlays'?(x[k]||[]).map(o=>o.extra+':'+o.r):x[k]),s2=JSON.stringify(k==='overlays'?(y[k]||[]).map(o=>o.extra+':'+o.r):y[k]);if(s1!==s2){diff++;console.log('DIFF',x.name,k,'\n  A',s1&&s1.slice(0,500),'\n  B',s2&&s2.slice(0,500))}}}
console.log('diffs',diff)
console.log('A logs',JSON.stringify(a.logs).slice(0,2000));console.log('B logs',JSON.stringify(b.logs).slice(0,2000))
