import {createRequire} from 'node:module';import fs from 'node:fs';
const ROOT='/home/user/spreadsheet-grid/';const {build}=createRequire(ROOT)('esbuild');
const [,,kind,out]=process.argv;const R=ROOT+'packages/react/';const D=kind==='old'?'/tmp/lz/old/spreadsheet-grid/':R,C=kind==='old'?'/tmp/lz/old/spreadsheet-grid-core/':ROOT+'packages/core/';
fs.rmSync(out,{recursive:true,force:true});
await build({entryPoints:['/tmp/lz/app/entry.tsx'],bundle:true,minify:true,format:'esm',splitting:true,outdir:out,define:{'process.env.NODE_ENV':'"production"','import.meta.env.DEV':'false'},nodePaths:[R+'node_modules',ROOT+'node_modules'],logLevel:'error',
plugins:[{name:'c',setup(b){b.onResolve({filter:/^LAZY$/},()=>({path:D+'dist/'+(kind==='full'?'index':'lazy')+'.js'}));b.onResolve({filter:/spreadsheet-grid-core/},a=>{const s=a.path.replace(/^@ishibashi0112\/spreadsheet-grid-core/,'').replace(/^\/internal(?=\/)/,'');return {path:C+'dist'+(s||'/index')+'.js'}})}}]});
fs.copyFileSync(D+'dist/style.css',out+'/style.css');fs.writeFileSync(out+'/index.html','<!doctype html><meta charset=utf8><link rel=stylesheet href=style.css><div id=root></div><script type=module src=entry.js></script>');
