import {T,runAll,cell,probe,snap} from './lib.mjs';
// 例外を投げる・Promise を返す・状態を変える
const G1=(name,body,o={})=>T(name,async p=>{const r=await p.evaluate(body).catch(e=>'EV '+String(e.message).slice(0,200));await p.waitForTimeout(o.w??250);const x=[r,await snap(p).catch(e=>String(e).slice(0,80)),o.noprobe?null:await probe(p,o.r??0,o.c??0)];if(o.after)x.push(await o.after(p));return x},{timeout:25000,...o});
const throwing={
 cellClassName:'{columns:ck(4).map((c,i)=>i===2?{...c,cellClassName:()=>{throw new Error("X")}}:c)}',
 valueFormatter:'{columns:ck(4).map((c,i)=>i===2?{...c,valueFormatter:()=>{throw new Error("X")}}:c)}',
 renderCell:'{columns:ck(4).map((c,i)=>i===2?{...c,renderCell:()=>{throw new Error("X")}}:c)}',
 getValue:'{columns:ck(4).map((c,i)=>i===2?{...c,getValue:()=>{throw new Error("X")}}:c)}',
};
for(const [k,v] of Object.entries(throwing))G1('throw-render-'+k,`(()=>{mountGrid({rows:mk(20),rowKeyGetter:rk,...${v}})})()`,{noprobe:1});
// 途中から投げる(通知や検査)
const mid={
 onRowsChange:'onRowsChange:()=>{throw new Error("X")}',
 onActiveCellChange:'onActiveCellChange:()=>{throw new Error("X")}',
 onStateChange:'onStateChange:()=>{throw new Error("X")}',
 onCellClick:'onCellClick:()=>{throw new Error("X")}',
 onSelectionChange:'onSelectionChange:()=>{throw new Error("X")}',
 onScroll:'onScroll:()=>{throw new Error("X")}',
 onUndoRedo:'onUndoRedoStateChange:()=>{throw new Error("X")}',
 onChangesChange:'trackChanges:true,onChangesChange:()=>{throw new Error("X")}',
 validateRow:'validateRow:()=>{throw new Error("X")}',
 validateRowPromise:'validateRow:async()=>"だめ"',
 canEditCellPromise:'canEditCell:async()=>false',
 rowsPromise:'onRowsChange:async()=>{throw new Error("X")}',
};
for(const [k,v] of Object.entries(mid))G1('throw-mid-'+k,`(()=>{mountGrid({rows:mk(100),columns:ck(4),rowKeyGetter:rk,${v}})})()`,{after:async p=>{await p.mouse.wheel(0,300);await p.waitForTimeout(150);await p.mouse.wheel(0,-300);await p.waitForTimeout(150);
  // その後も動くか: 別のセルを編集し、エディタが残っていないか
  const q=await probe(p,1,2,'yy');return [q,await p.evaluate(()=>({ed:G.el.querySelectorAll('input:not([type=search]):not(.ssg-bar input),textarea').length,ac:G.ref.current?.getActiveCell()}))]}});
const colmid={
 validateThrow:'validate:()=>{throw new Error("X")}',validatePromise:'validate:async()=>"だめ"',validateObj:'validate:()=>({a:1})',validateNum:'validate:()=>0',
 parseThrow:'parseClipboardValue:()=>{throw new Error("X")}',setValueThrow:'setValue:()=>{throw new Error("X")}',setValueUndef:'setValue:()=>undefined',setValueNull:'setValue:()=>null',setValuePromise:'setValue:async(r)=>r',
 noteThrow:'cellNote:()=>{throw new Error("X")}',editorNull:'editor:null',editorBad:'editor:{type:"zzz"}',editorForRowThrow:'editorForRow:()=>{throw new Error("X")}',customNoRender:'editor:{type:"custom"}',selNoOpt:'editor:{type:"select"}',cmpThrow:'comparator:()=>{throw new Error("X")}'
};
for(const [k,v] of Object.entries(colmid))G1('col-'+k,`(()=>{mountGrid({rows:mk(100),columns:ck(4).map((c,i)=>i===0?{...c,${v}}:c),rowKeyGetter:rk})})()`,{after:async p=>{const q=await probe(p,1,2,'yy');
  await cell(p,2,0).click({timeout:3000}).catch(()=>{});await p.keyboard.press('Control+c');await cell(p,3,0).click({timeout:3000}).catch(()=>{});await p.keyboard.press('Control+v');await p.waitForTimeout(100);await p.keyboard.press('Delete');await p.waitForTimeout(100);
  return [q,await p.evaluate(()=>({r3:G.rows()[3]?.c0,nul:G.rows().filter(r=>r==null||typeof r.then==='function').length,ed:G.el.querySelectorAll('.ssg-cell-editor,[data-ssg-editor]').length}))]}});
// 通知の中で表を変える
G1('reenter-onActive-select',()=>{const g=mountGrid({rows:mk(100),columns:ck(4),rowKeyGetter:rk,onActiveCellChange:()=>{const a=g.ref.current.getActiveCell();if(g.renders<3000)g.ref.current.selectCell((a.row+1)%50,0)}})},{after:p=>p.evaluate(()=>G.renders)});
G1('reenter-rows-in-onRows',()=>{const g=mountGrid({rows:mk(100),columns:ck(4),rowKeyGetter:rk,onRowsChange:r=>{g.setP(q=>({...q,rows:r.slice().reverse()}))}})});
G1('reenter-undo-in-onRows',()=>{let d=0;const g=mountGrid({rows:mk(100),columns:ck(4),rowKeyGetter:rk,onRowsChange:r=>{g.setP(q=>({...q,rows:r}));if(d++<200)g.ref.current.undo()}})});
G1('reenter-setCell-in-onRows',()=>{let d=0;const g=mountGrid({rows:mk(100),columns:ck(4),rowKeyGetter:rk,onRowsChange:r=>{g.setP(q=>({...q,rows:r}));if(d++<50)g.ref.current.setCellValues([{rowKey:'r5',columnKey:'c2',value:'n'+d}])}})},{after:p=>p.evaluate(()=>G.rows()[5].c2)});
G1('reenter-unmount-in-onRows',()=>{const g=mountGrid({rows:mk(100),columns:ck(4),rowKeyGetter:rk,onRowsChange:r=>{g.root.unmount()}})});
G1('reenter-unmount-in-active',()=>{const g=mountGrid({rows:mk(100),columns:ck(4),rowKeyGetter:rk,onActiveCellChange:r=>{g.root.unmount()}})},{});
G1('columns-toggle-in-active',()=>{const g=mountGrid({rows:mk(100),columns:ck(4),rowKeyGetter:rk,onActiveCellChange:()=>g.setP(q=>({...q,columns:q.columns.length?[]:ck(4)}))})});
// キー
const keys={rand:'()=>Math.random()',same:'()=>"r0"',undef:'()=>undefined',nul:'()=>null',nan:'()=>NaN',obj:'r=>({k:r.id})',empty:'()=>""',proto:'(r,i)=>i===0?"__proto__":i===1?"constructor":r.id',num:'(r,i)=>i',mixed:'(r,i)=>i%2?"1":1',quote:'(r,i)=>`"]${i}\\n\\\\`',thr:'()=>{throw new Error("K")}',sym:'()=>Symbol("a")',bool:'()=>true'};
for(const [k,v] of Object.entries(keys))T('key-'+k,async p=>{const r=await p.evaluate(`(()=>{mountGrid({rows:mk(60),columns:ck(4),rowKeyGetter:${v},trackChanges:{rows:true},enableRowSelection:true,find:true,animateRows:true,detailRow:{render:()=>null}})})()`).catch(e=>String(e).slice(0,100));await p.waitForTimeout(300);
 const o=[await snap(p)];const c=p.locator('.ssg-body-row').nth(1).locator('[data-ssg-col-key=c2]').first();try{await c.click({timeout:3000});await p.keyboard.type('zz');await p.keyboard.press('Enter');await p.waitForTimeout(150);
 o.push(await p.evaluate(()=>G.rows().map((r,i)=>r.c2==='zz'?i:-1).filter(i=>i>=0)));o.push(await p.evaluate(()=>[G.ref.current.getChanges(),G.renders].map(x=>JSON.stringify(x)?.slice(0,200))));
 const n=await p.evaluate(()=>G.renders);await p.waitForTimeout(500);o.push(['idle renders',await p.evaluate(()=>G.renders)-n]);await p.mouse.wheel(0,600);await p.waitForTimeout(200);o.push(await p.evaluate(()=>[...G.el.querySelectorAll('[data-ssg-col-key=c0]')].slice(0,40).map(e=>e.textContent).join(',').slice(0,200)));
 await p.keyboard.press('Control+z');await p.waitForTimeout(150);o.push(await p.evaluate(()=>G.rows().filter(r=>r.c2==='zz').length));}catch(e){o.push(String(e.message).slice(0,150))}return o},{timeout:20000});
runAll(process.argv[2]);