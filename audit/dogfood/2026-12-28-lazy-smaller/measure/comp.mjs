import {createRequire} from 'node:module';const ROOT='/home/user/spreadsheet-grid/';const {build}=createRequire(ROOT)('esbuild');
const pkg=process.argv[2]||'react';
const r=await build({stdin:{contents:`export { SpreadsheetGrid } from './packages/${pkg}/dist/lazy.js';`,resolveDir:ROOT},bundle:true,minify:true,format:'esm',splitting:true,write:false,outdir:'/x',metafile:true,external:['react','react-dom','react/jsx-runtime','solid-js','@solidjs/web'],define:{'process.env.NODE_ENV':'"production"','import.meta.env.DEV':'false'},logLevel:'error',
plugins:[{name:'c',setup(b){b.onResolve({filter:/spreadsheet-grid-core/},a=>{const s=a.path.replace(/^@ishibashi0112\/spreadsheet-grid-core/,'').replace(/^\/internal(?=\/)/,'');return {path:ROOT+'packages/core/dist'+(s||'/index')+'.js'}})}}]});
const m=r.metafile.outputs,ent=Object.keys(m).find(k=>m[k].entryPoint==='<stdin>');const seen=new Set();const w=k=>{if(seen.has(k))return;seen.add(k);m[k].imports.filter(i=>i.kind==='import-statement'&&m[i.path]).forEach(i=>w(i.path))};w(ent);
const c={};for(const k of seen)for(const[i,v]of Object.entries(m[k].inputs))c[i.replace(/^packages\/|dist\//g,'')]=(c[i]||0)+v.bytesInOutput;
const e=Object.entries(c).sort((a,b)=>b[1]-a[1]);console.log('total',e.reduce((s,x)=>s+x[1],0));console.log(e.filter(x=>x[1]>1100).map(x=>x.join(' ')).join('\n'));
if(process.argv[3]){const st=new Set(Object.keys(c).map(x=>x));const inp=r.metafile.inputs;const sh=i=>i.replace(/^packages\/|dist\//g,'');
for(const q of process.argv[3].split(',')){console.log('==',q);for(const[k,v]of Object.entries(inp))for(const im of v.imports)if(im.path.includes(q)&&im.kind==='import-statement')console.log('  ',sh(k),st.has(sh(k))?'STATIC':'')}
console.log('small total',e.filter(x=>x[1]<=1100).reduce((s,x)=>s+x[1],0))}
