const fs=require('fs'),path=require('path');
const fw=process.argv[2]; const ROOT='/home/user/spreadsheet-grid/';
const base='/tmp/audit28/a2/'+(fw==='solid'?'s':'r'); const ts=require(base+'/node_modules/typescript');
const PK='@ishibashi0112/spreadsheet-grid'+(fw==='solid'?'-solid':'');
const EN=process.argv[3]==='en';
const files=[];(function w(d){for(const f of fs.readdirSync(d)){const p=d+'/'+f;if(fs.statSync(p).isDirectory())w(p);else if(f.endsWith('.mdx')&&(EN?f.endsWith('.en.mdx'):!f.endsWith('.en.mdx'))&&!p.includes('/docs/api/'))files.push(p)}})(ROOT+'website/content/docs');
const s=EN?'packages/react/API_REFERENCE.en.md':'packages/react/API_REFERENCE.md';
for(const f of [s,...(EN?['README.md']:['README.ja.md','packages/react/README.md','packages/solid/README.md','packages/react/skills/spreadsheet-grid/SKILL.md','packages/solid/skills/spreadsheet-grid/SKILL.md','packages/core/README.md'])]) if(fs.existsSync(ROOT+f))files.push(ROOT+f);
const out=base+'/ex'+(EN?'en':'');fs.rmSync(out,{recursive:true,force:true});fs.mkdirSync(out,{recursive:true});
// exports
const exp={};for(const e of ['','/ai','/lite','/lazy','/testing','/locales/en']){const d=base+'/node_modules/'+PK;const pj=JSON.parse(fs.readFileSync(d+'/package.json'));const x=pj.exports[e?'.'+e:'.'];if(!x)continue;const f=(function t(o){if(typeof o==='string')return /\.d\.c?ts$/.test(o)?o:null;for(const k in o){const r=t(o[k]);if(r)return r}})(x);
const pr=ts.createProgram([path.join(d,f)],{moduleResolution:100,module:99,skipLibCheck:true,jsx:1});const c=pr.getTypeChecker();for(const y of c.getExportsOfModule(c.getSymbolAtLocation(pr.getSourceFile(path.join(d,f)))))if(!(y.name in exp))exp[y.name]=PK+e}
fs.writeFileSync(base+'/exports.json',JSON.stringify(exp,null,1));
const manifest=[];let n=0;
const ok=(c)=>ts.createSourceFile('a.tsx',c,99,true,4).parseDiagnostics.length===0;
for(const f of files){const L=fs.readFileSync(f,'utf8').split('\n');for(let i=0;i<L.length;i++){const m=/^(\s*)```(\w+)(.*)$/.exec(L[i]);if(!m){continue}
 let j=i+1;const b=[];while(!/^\s*```\s*$/.test(L[j])){b.push(L[j].startsWith(m[1])?L[j].slice(m[1].length):L[j]);j++}
 const start=i+1;const lang=m[2];const tab=/tab="([^"]+)"/.exec(m[3])?.[1];i=j;
 if(!/^(tsx?|jsx?)$/.test(lang))continue;if(fw==='solid'?tab==='React':tab==='Solid')continue;
 if(fw==='solid'&&(/docs\/react\/|packages\/react\/README|README/.test(f)&&!/packages\/solid/.test(f)))continue;if(fw!=='solid'&&/docs\/solid\/|packages\/solid/.test(f))continue;
 let code=b.join('\n').replace(/^\s*(\/\/ )?(\.\.\.|…)\s*$/gm,'').replace(/^'use client';?$/m,'');
 const imps=[];const body=code.replace(/^import[\s\S]*?from\s*['"][^'"]+['"];?.*$|^import\s*['"][^'"]+['"];?.*$/gm,x=>{imps.push(x);return x.replace(/[^\n]/g,'')});
 const t=body.replace(/^(\s*\/\/.*\n|\s*\/\*[\s\S]*?\*\/\s*|\s+)*/,'');
 const P='const __g = <SpreadsheetGrid rows={rows} columns={columns} ',cands={
  props:P+'\n'+body+'\n/>;', cols:'const __c: GridColumn<any>[] = [\n'+body+'\n];', colsobj:'const __c: GridColumn<any>[] = [{ key:"_k", width:1,\n'+body+'\n}];',
  mod:body, fn:'async function __f() {\n'+body+'\n}', frag:'const __g = <>\n'+body+'\n</>;', obj:'const __o = {\n'+body+'\n};'};
 let order=['mod','fn','props','cols','colsobj','frag','obj'];
 if(/^[\w]+(=\{|=")/.test(t)||/^\{\.\.\./.test(t))order=['props',...order];else if(/^\{/.test(t))order=['cols',...order];else if(/^\w+:/.test(t))order=['colsobj',...order];
 const k=order.find(o=>ok(cands[o]));
 const id=String(++n).padStart(3,'0');const name=path.basename(f).replace(/\W/g,'_');
 manifest.push({id,f:f.replace(ROOT,''),line:start,lang,tab,k:k||'NONE',name:id+'_'+name+'.tsx'});
 if(!k){fs.writeFileSync(out+'/'+id+'_'+name+'.txt',body);continue}
 fs.writeFileSync(out+'/'+id+'_'+name+'.tsx',imps.join('\n')+'\n//@@DECL\n'+cands[k]+'\nexport {};\n')
}}
fs.writeFileSync(base+'/manifest'+(EN?'en':'')+'.json',JSON.stringify(manifest,null,1));
const c={};manifest.forEach(m=>c[m.k]=(c[m.k]||0)+1);console.log(fw,manifest.length,c,manifest.filter(m=>m.k==='NONE').map(m=>m.f+':'+m.line).join('\n'));