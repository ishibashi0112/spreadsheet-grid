import {T,runAll,cell,probe,snap} from './lib.mjs';
const G1=(name,body,o={})=>T(name,async p=>{const r=await p.evaluate(body).catch(e=>'EV '+String(e.message).slice(0,200));await p.waitForTimeout(o.w??250);const x=[r,await snap(p).catch(e=>String(e).slice(0,80)),o.noprobe?null:await probe(p,o.r??0,o.c??0)];if(o.after)x.push(await o.after(p));return x},{timeout:25000,...o});
for(const w of ['0','-50','NaN','Infinity','-Infinity','1e9','0.4','"100"','null','"auto"','{}'])
 G1('w-'+w,`(()=>{mountGrid({rows:mk(5),columns:ck(5).map((c,i)=>i===1?{...c,width:${w}}:c),rowKeyGetter:rk})})()`,{after:async p=>p.evaluate(()=>[...G.el.querySelectorAll('[data-ssg-col-key]')].slice(0,5).map(e=>e.style.left+'/'+e.style.width))});
for(const h of ['0','0.3','33.33','10000','-10','NaN','Infinity','1e9','"36"','null'])
 G1('rowH-'+h,`(()=>{mountGrid({rows:mk(500),columns:ck(5),rowKeyGetter:rk,rowHeight:${h}})})()`);
for(const h of ['0','-10','NaN','1','"0px"','"100%"','""','"abc"','null','1e9','Infinity'])
 G1('height-'+h,`(()=>{mountGrid({rows:mk(500),columns:ck(5),rowKeyGetter:rk,height:${h}})})()`);
for(const h of ['0','-10','NaN','5000','Infinity'])
 G1('headerH-'+h,`(()=>{mountGrid({rows:mk(500),columns:ck(5),rowKeyGetter:rk,headerHeight:${h}})})()`);
for(const [n,f] of Object.entries({neg:'()=>-5',nan:'()=>NaN',inf:'()=>Infinity',big:'()=>1e7',rand:'()=>20+Math.random()*80',str:'()=>"50"',promise:'()=>Promise.resolve(3)',throw:'()=>{throw new Error("H")}',frac:'()=>0.01'}))
 G1('getRH-'+n,`(()=>{mountGrid({rows:mk(500),columns:ck(5),rowKeyGetter:rk,getRowHeight:${f}})})()`);
G1('getRH-rand-newfn-each',()=>{mountGrid({rows:mk(500),columns:ck(5),rowKeyGetter:rk},{each:p=>({...p,getRowHeight:()=>20+Math.random()*80})})});
G1('allnew-each',()=>{mountGrid({rows:mk(500),columns:ck(5),rowKeyGetter:rk},{each:p=>({...p,rows:p.rows.map(r=>({...r})),columns:p.columns.map(c=>({...c})),rowKeyGetter:r=>r.id,rangeDecorations:[{id:'a',rowKeys:['r1'],columnKeys:['c0']}],columnGroups:[{key:'g',title:'g',children:['c0','c1']}],pagination:{pageSize:20},trackChanges:{rows:true},find:{replace:true},localeText:{},classNames:{},totalRow:{},newRow:{placeholder:'x'},onStateChange:()=>{},createRow:()=>({id:'x'+Math.random()}),pinnedTopRows:mk(1).map(r=>({...r,id:'p'})),cellNotes:[],onCellNotesChange:()=>{},onActiveCellChange:()=>{},initialState:{},headerFilters:{operators:true},getRowHeight:()=>40,canEditCell:()=>true})})});
G1('allnew-each-setstate',()=>{let k=0;const g=mountGrid({rows:mk(500),columns:ck(5),rowKeyGetter:rk},{each:p=>({...p,rows:p.rows.map(r=>({...r})),columns:p.columns.map(c=>({...c})),rowKeyGetter:r=>r.id,trackChanges:true,pagination:true,find:true,onStateChange:s=>{k++;g.setP(q=>({...q,_s:k}))},onActiveCellChange:()=>g.setP(q=>({...q,_a:++k})),onChangesChange:()=>g.setP(q=>({...q,_c:++k})),onScroll:()=>g.setP(q=>({...q,_d:++k})),onPageChange:()=>g.setP(q=>({...q,_p:++k})),onFindChange:()=>g.setP(q=>({...q,_f:++k})),onUndoRedoStateChange:()=>g.setP(q=>({...q,_u:++k}))})})},{after:async p=>{await p.keyboard.press('Control+f');await p.keyboard.type('1');await p.waitForTimeout(500);const a=await p.evaluate(()=>G.renders);await p.waitForTimeout(500);return [a,await p.evaluate(()=>G.renders)]}});
G1('dupcolkey',()=>{const c=ck(4);c[2].key='c0';c[2].title='DUP';mountGrid({rows:mk(5),columns:c,rowKeyGetter:rk})});
G1('emptycolkey',()=>{const c=ck(4);c[2].key='';mountGrid({rows:mk(5),columns:c,rowKeyGetter:rk})});
G1('protocolkey',()=>{const c=ck(4);c[2].key='__proto__';c[3].key='constructor';mountGrid({rows:mk(5),columns:c,rowKeyGetter:rk,trackChanges:true,showSelectionAggregates:true,totalRow:true})});
G1('columns-null-entry',()=>{mountGrid({rows:mk(5),columns:[...ck(2),null,undefined,...ck(5).slice(3)],rowKeyGetter:rk})});
G1('columns-undefined',()=>{mountGrid({rows:mk(5),rowKeyGetter:rk})},{noprobe:1});
G1('rows-undefined',()=>{mountGrid({columns:ck(3),rowKeyGetter:rk})},{noprobe:1});
G1('rows-null',()=>{mountGrid({rows:null,columns:ck(3),rowKeyGetter:rk})},{noprobe:1});
G1('rows-null-to-rows',async()=>{const g=mountGrid({rows:undefined,columns:ck(3),rowKeyGetter:rk});await wait(200);await g.set({rows:mk(5)});});
G1('rows-with-null',()=>{const r=mk(5);r[2]=null;r[4]=undefined;mountGrid({rows:r,columns:ck(3),rowKeyGetter:r=>r?.id})});
G1('rows-with-null-nogetter',()=>{const r=mk(5);r[2]=null;mountGrid({rows:r,columns:ck(3)})},{noprobe:1});
G1('rows-sparse',()=>{const r=new Array(10);r[3]={id:'r0',c0:'0-0'};mountGrid({rows:r,columns:ck(3),rowKeyGetter:(r,i)=>r?.id??i})},{});
G1('rows-prims',()=>{mountGrid({rows:['a',1,true,Symbol('x'),10n],columns:ck(3),rowKeyGetter:(r,i)=>'r'+i})},{noprobe:1});
G1('rows-frozen',()=>{mountGrid({rows:Object.freeze(mk(5).map(Object.freeze)),columns:Object.freeze(ck(3).map(Object.freeze)),rowKeyGetter:rk})});
G1('rows-proxy',()=>{mountGrid({rows:mk(5).map(r=>new Proxy(r,{})),columns:ck(3),rowKeyGetter:rk})});
G1('rows-class',()=>{class R{#s=1;constructor(o){Object.assign(this,o)}get c9(){return this.c0+'!'}};mountGrid({rows:mk(5).map(r=>new R(r)),columns:[...ck(3),{key:'c9',title:'g',width:80}],rowKeyGetter:rk})},{after:p=>p.evaluate(()=>[G.rows()[0].constructor.name,G.el.querySelector('[data-ssg-col-key=c9]')?.textContent])});
G1('rows-circular',()=>{const r=mk(5);r.forEach(x=>{x.self=x;x.c2=x});mountGrid({rows:r,columns:ck(3),rowKeyGetter:rk,find:true,trackChanges:true})});
G1('rows-notext',()=>{const r=mk(5);r[0].c2=Object.create(null);r[1].c2=Symbol('q');r[2].c2=()=>1;r[3].c2=new Date(NaN);r[4].c2=10n;mountGrid({rows:r,columns:ck(3),rowKeyGetter:rk,find:true,trackChanges:true})});
G1('getter-throws-row',()=>{const r=mk(5);Object.defineProperty(r[2],'c2',{get(){throw new Error('GT')},enumerable:true});mountGrid({rows:r,columns:ck(3),rowKeyGetter:rk})},{noprobe:1});
runAll(process.argv[2]);