// 文書のバッククォートの中の識別子が、d.ts / dist / CSS / 本文のどこにも無いものを出す
const fs=require('fs'),path=require('path'),R='/home/user/spreadsheet-grid'
const walk=(d,f,o=[])=>{for(const e of fs.readdirSync(d,{withFileTypes:true})){if(e.name==='node_modules')continue;const p=path.join(d,e.name);e.isDirectory()?walk(p,f,o):f(p)&&o.push(p)}return o}
let code='';for(const p of ['core','react','solid'].flatMap(x=>walk(R+'/packages/'+x+'/src',p=>/\.(tsx?|css)$/.test(p)&&!/test/.test(p))))code+=fs.readFileSync(p,'utf8')
for(const x of ['react','solid'])code+=fs.readFileSync(R+'/packages/'+x+'/package.json','utf8')
const words=new Set(code.match(/[A-Za-z_$][\w$]*/g))
const docs=[...walk(R+'/website/content/docs',p=>p.endsWith('.mdx')&&!p.endsWith('.en.mdx')&&!p.includes('/api/')),R+'/packages/react/API_REFERENCE.md',R+'/README.md',R+'/packages/react/README.md',R+'/packages/react/skills/spreadsheet-grid/SKILL.md',R+'/packages/solid/skills/spreadsheet-grid-solid/SKILL.md']
const hit={};for(const d of docs){let t=fs.readFileSync(d,'utf8');const blocks=(t.match(/```[\s\S]*?```/g)||[]).join('\n');t=t.replace(/```[\s\S]*?```/g,m=>m.replace(/[^\n]/g,''));t.split('\n').forEach((l,i)=>{for(const m of l.matchAll(/`([^`]+)`/g))for(const w of m[1].match(/[A-Za-z_$][\w$]{3,}/g)||[])if(!words.has(w)&&!new RegExp('\\b'+w.replace(/\$/g,'\\$')+'\\b').test(blocks))(hit[w]??=[]).push(path.relative(R,d)+':'+(i+1))})}
for(const w of Object.keys(hit).sort())console.log(w,hit[w].slice(0,2).join(' '),hit[w].length)