import {createRequire} from 'node:module';import {gzipSync} from 'node:zlib';import {readFileSync} from 'node:fs';
const ROOT='/home/user/spreadsheet-grid/';const {build}=createRequire(ROOT)('esbuild');
const N=['filtering','columnMenu','toolPanel','columnAutosize','columnReorder','excelShortcuts','multiRangeSelection','motionExtras','selectionAggregates'];
export async function size(stub,code="export { SpreadsheetGrid } from './packages/react/dist/lazy.js';"){
 const r=await build({stdin:{contents:code,resolveDir:ROOT},bundle:true,minify:true,format:'esm',splitting:true,write:false,outdir:'/x',metafile:true,external:['react','react-dom','react/jsx-runtime','solid-js','@solidjs/web'],define:{'process.env.NODE_ENV':'"production"','import.meta.env.DEV':'false'},logLevel:'error',
 plugins:[{name:'c',setup(b){b.onResolve({filter:/spreadsheet-grid-core/},a=>{const s=a.path.replace(/^@ishibashi0112\/spreadsheet-grid-core/,'').replace(/^\/internal(?=\/)/,'');return {path:ROOT+'packages/core/dist'+(s||'/index')+'.js'}});
  b.onResolve({filter:/^\./},a=>{if(a.kind==='import-statement'&&/lazySpreadsheetGrid\.js$/.test(a.importer)){const n=stub.find(n=>new RegExp('/'+n+'(-[\\w-]+)?\\.js$').test(a.path));if(n)return{path:n,namespace:'stub'}}});
  b.onLoad({filter:/.*/,namespace:'stub'},a=>({contents:`export const t=undefined;export const ${a.path}Feature=undefined;`}))}}]});
 const m=r.metafile.outputs,ent=Object.keys(m).find(k=>m[k].entryPoint==='<stdin>');const seen=new Set();const w=k=>{if(seen.has(k))return;seen.add(k);m[k].imports.filter(i=>i.kind==='import-statement'&&m[i.path]).forEach(i=>w(i.path))};w(ent);
 let s=0;for(const f of r.outputFiles){const k=Object.keys(m).find(k=>f.path.endsWith(k.replace(/^.*\/x\//,'/').replace(/^(\.\.\/)*/,'/').replace('//','/')));if(seen.has(k))s+=gzipSync(f.contents,{level:9}).length}return s/1024}
if(import.meta.url.endsWith(process.argv[1])){const base=await size([]);console.log('base',base.toFixed(2),'all9',(await size(N)).toFixed(2));for(const n of N)console.log(n,(base-await size([n])).toFixed(2));}
