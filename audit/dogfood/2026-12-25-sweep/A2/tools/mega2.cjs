// 全部入りの表で決まった操作をし、値が狙ったセルだけに入ることを見る
const {M}=require('./mega.cjs')
require('./lib.cjs').run(async u=>{const {mount,ev,key,type,wait,click,ok,eq,sel,act,page,cell}=u
 const at=()=>ev(()=>{const g=window.grid,a=g.getActiveCell();return a&&{k:g.getRowKey(a.row),c:a.col}})
 const snap=()=>ev(()=>JSON.stringify(window.rows())); const diff=async b=>ev(b=>{const a=new Map(JSON.parse(b).map(r=>[r.id,r]));const o=[];for(const r of window.rows()){const p=a.get(r.id);if(!p){o.push('+'+r.id);continue}for(const k in r)if(JSON.stringify(r[k])!==JSON.stringify(p[k]))o.push(r.id+'.'+k+'='+r[k])}return o},b)
 for(const mode of (process.env.MODES||'tree,group,label,rowedit').split(',')){
  await u.group(mode,async()=>{
  await mount(M[mode],700);u.errs.length=0; const base=await snap()
  const col=async k=>ev(k=>window.grid.getColIndex(k),k)
  const go=async(r,k)=>{await ev(([r,k])=>{window.grid.selectCell(r,window.grid.getColIndex(k),{scrollIntoView:true});window.grid.focus()},[r,k]);await wait(80);return ev(r=>window.grid.getRowKey(r),r)}
  // データの行を選ぶ
  const rowsV=await ev(()=>{const o=[];for(let i=0;i<20;i++){const k=window.grid.getRowKey(i);if(typeof k==='number'&&window.rows().find(r=>r.id===k&&!r.label))o.push(i)}return o})
  const r1=rowsV[1]
  let id=await go(r1,'note');await type('X1');await key('Enter');if(mode==='rowedit'){await ev(()=>window.grid.stopRowEdit());}await wait(150)
  eq(mode+' 1 セル編集',await diff(base),[id+'.note=X1'])
  await ev(()=>window.grid.undo());await wait(100);eq(mode+' undo',await diff(base),[])
  id=await go(r1,'qty');await type('8');await key('Tab');if(mode==='rowedit')await ev(()=>window.grid.stopRowEdit());await wait(150);eq(mode+' 数',await diff(base),[id+'.qty=8'])
  await ev(()=>window.grid.undo());await wait(100)
  id=await go(r1,'note');await key('Control+c');await wait(80);const r2=rowsV[4];const id2=await go(r2,'code');await key('Control+v');await wait(200)
  eq(mode+' 貼り付け',(await diff(base)),[id2+'.code=n'+(id-1)]);await ev(()=>window.grid.undo());await wait(100)
  await go(r2,'code');await key('Delete');await wait(100);eq(mode+' Delete',await diff(base),[id2+'.code='+((await ev(i=>window.rows().find(r=>r.id===i).code,id2))??'null')]);await ev(()=>window.grid.undo());await wait(100);eq(mode+' undo2',await diff(base),[])
  // 並べ替え + 絞り込み + 2 ページ目で編集
  await ev(()=>window.grid.applyState({sort:[{columnKey:'price',direction:'desc'}]}));await wait(200);await ev(()=>window.grid.setPage(2));await wait(300)
  const pi=await ev(()=>window.grid.getPageInfo());const vr=await ev(()=>{for(let i=22;i<40;i++){const k=window.grid.getRowKey(i);if(typeof k==='number'&&window.rows().find(r=>r.id===k&&!r.label))return i}return -1})
  id=await go(vr,'note');await type('P2');await key('Enter');if(mode==='rowedit')await ev(()=>window.grid.stopRowEdit());await wait(200);eq(mode+' 2 ページ目 '+JSON.stringify(pi),await diff(base),[id+'.note=P2'])
  await ev(()=>window.grid.undo());await wait(150);eq(mode+' undo3',await diff(base),[])
  await ev(()=>window.grid.applyState({sort:[],filters:{globalText:'みかん'}}));await wait(500);const vis=await ev(()=>window.grid.getRowCounts());
  await key('Control+a');await wait(100);await ev(()=>window.grid.focus());await key('Control+a','Control+c');await wait(300);const t=(await u.read()).split('\n').length;console.log('  ',u.fw,mode,'絞り込み',JSON.stringify(vis),'Ctrl+A コピーの行',t)
  await ev(()=>window.grid.applyState({filters:{globalText:'',columnFilters:{}}}));await wait(400)
  if(mode!=='rowedit'){await go(r1,'done');const b=await snap();await key('Space');await wait(100);ok(mode+' チェック',(await diff(b)).length===1,await diff(b));await ev(()=>window.grid.undo());await wait(100)}
  if(mode==='tree'||mode==='label'||mode==='rowedit'){await ev(()=>window.grid.focusNewRow());await wait(400);const n0=await ev(()=>window.rows().length);await type('N1');await key('Enter');await wait(400);const last=await ev(()=>JSON.stringify([window.rows().length,window.rows().at(-1)]));console.log('  ',u.fw,mode,'入力行',n0,last);await ev(()=>window.grid.stopRowEdit?.())}
  const ex=await ev(()=>{const d=window.grid.getExportData({scope:'view',includeTotalRow:true,includePinnedRows:true,includeColumnGroups:true,includeCellSpans:true,includeNotes:true,includeRowKeys:true});return [d.rows.length,Object.keys(d)]});console.log('  ',u.fw,mode,'エクスポート',JSON.stringify(ex))
  ok(mode+' 例外なし',u.errs.length===0,[...new Set(u.errs)])
 })}
})