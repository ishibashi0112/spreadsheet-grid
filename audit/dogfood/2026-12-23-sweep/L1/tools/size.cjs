const fs=require('fs'),z=require('zlib'),p=require('path')
for(const a of ['P1','P4','OV1','P3'])for(const v of ['full','lazy']){const d=`dist/${a}-${v}`;const m=JSON.parse(fs.readFileSync(d+'/.vite/manifest.json'));const seen=new Set();const go=k=>{if(seen.has(k))return;seen.add(k);(m[k].imports||[]).forEach(go)};Object.keys(m).filter(k=>m[k].isEntry).forEach(go)
const g=f=>z.gzipSync(fs.readFileSync(p.join(d,f))).length;const js=[...seen].map(k=>m[k].file).filter(f=>f.endsWith('.js'));const all=fs.readdirSync(d+'/assets').filter(f=>f.endsWith('.js'))
console.log(a,v,'静的',js.length,'個',(js.reduce((s,f)=>s+g(f),0)/1024).toFixed(1)+'KB','全JS',all.length,'個',(all.reduce((s,f)=>s+g('assets/'+f),0)/1024).toFixed(1)+'KB')}
