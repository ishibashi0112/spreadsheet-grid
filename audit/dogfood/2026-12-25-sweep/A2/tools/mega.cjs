// 文書で一緒に使えるものを全部 1 つの表に。固定の操作のあと、乱数の操作 → 全部元に戻すと最初の行に戻るか
const COMMON=`columnGroups:[{key:'g1',title:'品',collapsible:true,children:['name','qty','price']},{key:'g2',title:'状',collapsible:{keep:['status']},children:['date','status','done']}],
 headerFilters:{operators:true},filterConditions:2,enableAdvancedFilter:true,pagination:{pageSize:20},newRow:{placeholder:'追加'},createRow:()=>({id:Date.now()%1e6+Math.floor(Math.random()*1e6)*1e6,code:'',name:'',qty:null,price:null,date:'',status:'open',done:false,note:'',memo:''}),
 trackChanges:{rows:true,baseline:h.mkRows(120),showRemoved:true,showOriginal:true},
 detailRow:{height:90,render:({row})=>'詳細 '+(typeof row==='function'?'':row.name)},
 pinnedTopRows:[{id:'t',name:'目標',qty:10}],pinnedBottomRows:[{id:'b',name:'前年',qty:20}],totalRow:true,fillHandle:true,find:{replace:true},
 enableContextMenu:'standard',cellNotes:[{rowKey:2,columnKey:'name',text:'メモ'}],onCellNotesChange:()=>{},
 rangeDecorations:[{id:'a',rowKeys:[2,3,4],columnKeys:['name','qty'],label:'担当 A',color:'#7c3aed'}],
 getRowHeight:(r)=>r.id%5===0?60:undefined,imeDirectInput:true,copyFormat:'rich',copyHeaders:true,highlightChanges:true,hoverHighlight:'cross',scrollHint:true,enableRowSelection:true,showRowNumbers:true,
 columnDragMotion:'live',rowDragMotion:'live',activeCellFollows:'row',validateRow:(r)=>r.qty===13?{qty:'13 は不可'}:undefined,printShortcut:true,printTitle:undefined,`
const COLS=(x)=>`columns:(()=>{const c=h.mkCols();c[0].pinned='left';c[1].wrapText=true;c[2].conditionalFormat={type:'dataBar'};c[3].validate=(v)=>v>9000?'高い':true;c[5].spanRows=true;c[7].colSpan=({row})=>row&&row.id%7===0?2:1;c[8].pinned='right';${x||''};return c})(),`
const M={
 tree:`{rows:h.mkRows(120).map((r,i)=>({...r,parent:i%6===0?null:r.id-(i%6)})),${COMMON}${COLS()}treeData:{getParentKey:r=>r.parent,column:'name'}}`,
 group:`{rows:h.mkRows(120),${COMMON}${COLS("c[5].rowGroup=true;delete c[5].spanRows;c[1].spanRows=true")}}`,
 label:`{rows:h.mkRows(120).map((r,i)=>i%10===0?{...r,label:'見出し'+i}:r),${COMMON}${COLS()}enableRowDrag:true,labelRow:{isLabelRow:r=>!!r.label,getLabel:r=>r.label,sticky:true}}`,
 rowedit:`{rows:h.mkRows(120),${COMMON}${COLS()}editMode:'row',enableRowDrag:true}`,
}
module.exports.M=M
const N=+(process.env.N||150),SEEDS=(process.env.SEEDS||'1').split(',').map(Number),MODES=(process.env.MODES||'tree,group,label,rowedit').split(',')
if(require.main===module)require('./lib.cjs').run(async u=>{
 const {page,ev,key,type,wait}=u
 for(const mode of MODES)for(const seed of SEEDS){
  let s=seed*7919;const R=n=>{s=(s*1103515245+12345)&0x7fffffff;return Math.floor(s/65536)%n}
  const trail=[];const to=(p,ms=20000)=>Promise.race([p,new Promise((_,j)=>setTimeout(()=>j(new Error('固まった')),ms))])
  try{
   await u.mount(M[mode],600);const init=await ev(()=>JSON.stringify(window.rows()))
   if(u.errs.length){console.log(mode,'開いたとき',[...new Set(u.errs.map(e=>e.slice(0,220)))]);u.errs.length=0}
   let wrong=0
   for(let i=0;i<N;i++){
    const k=R(16);let d
    const pt=async(sel)=>{const l=page.locator(sel);const n=await l.count();if(!n)return null;const b=await l.nth(R(n)).boundingBox().catch(()=>null);return b&&b.y>0&&b.y<890?{x:Math.min(b.x+b.width/2,1295),y:b.y+b.height/2}:null}
    if(k<3){const p=await pt('.ssg-body-cell[data-ssg-col-key]');d='click';if(p)await page.mouse.click(p.x,p.y)}
    else if(k===3){const p=await pt('.ssg-body-cell[data-ssg-col-key]');d='dbl';if(p)await page.mouse.dblclick(p.x,p.y)}
    else if(k===4){const a=await pt('.ssg-body-cell[data-ssg-col-key]'),b=await pt('.ssg-body-cell[data-ssg-col-key]');d='drag';if(a&&b){await page.mouse.move(a.x,a.y);await page.mouse.down();await page.mouse.move(b.x,b.y,{steps:4});await page.mouse.up()}}
    else if(k===5){const p=await pt('.ssg-body-cell[data-ssg-col-key]');d='menu';if(p){await page.mouse.click(p.x,p.y,{button:'right'});await wait(60);const q=await pt('[role=menuitem]:not([disabled]):not([aria-disabled=true])');if(q&&R(3))await page.mouse.click(q.x,q.y);else await page.keyboard.press('Escape')}}
    else if(k===6){const p=await pt('.ssg-root button:visible, .ssg-tree-toggle');d='button';if(p)await page.mouse.click(p.x,p.y)}
    else if(k===7){d='type';await page.keyboard.type(['12','5','abc','2026/3/4','13'][R(5)],{delay:5});await page.keyboard.press(['Enter','Tab','Escape','Control+Enter'][R(4)])}
    else if(k<11){d=['ArrowDown','ArrowUp','ArrowLeft','ArrowRight','Tab','Shift+ArrowDown','Shift+ArrowRight','PageDown','Control+End','Control+Home','Control+a','Shift+Space','Escape','Enter','F2','Space'][R(16)];await page.keyboard.press(d)}
    else if(k===11){d=['Delete','Control+d','Control+r','Control+;'][R(4)];await page.keyboard.press(d)}
    else if(k===12){d='copy-paste';await page.keyboard.press(R(2)?'Control+c':'Control+x');const p=await pt('.ssg-body-cell[data-ssg-col-key]');if(p)await page.mouse.click(p.x,p.y);await page.keyboard.press('Control+v');await wait(60)}
    else if(k===13){d=R(3)?'Control+z':'Control+y';await page.keyboard.press(d)}
    else if(k===14){d='api'+R(1);const q=R(8);d='api'+q;await ev(q=>{const g=window.grid;try{[()=>g.setPage(2),()=>g.expandAllTreeRows?.(),()=>g.collapseAllTreeRows?.(),()=>g.applyState({sort:[{columnKey:'qty',direction:'asc'}]}),()=>g.applyState({sort:[]}),()=>g.applyState({filters:{globalText:'り'}}),()=>g.clearFilters?.()??g.applyState({filters:{globalText:'',columnFilters:{}}}),()=>g.setColumnGroupOpen('g1',Math.random()<.5)][q]()}catch(e){console.error('API '+q+' '+e.message)}},q)}
    else {const p=await pt('.ssg-header-cell[data-ssg-col-key]');d='head';if(p)await page.mouse.click(p.x,p.y)}
    trail.push(d);await wait(15)
    await to(ev(()=>1))
    if(u.errs.length){const e=[...new Set(u.errs)];u.errs.length=0;for(const x of e)console.log(`[${u.fw}] ${mode} s${seed} #${i} ${trail.slice(-3).join('→')}: ${x}`)}
    if(!(await ev(()=>!!document.querySelector('.ssg-root')))){console.log(u.fw,mode,seed,'表が消えた #'+i,trail.slice(-5));break}
   }
   await key('Escape','Escape','Escape');await ev(()=>window.grid.stopRowEdit?.({cancel:true}));await wait(200)
   const n=await ev(async()=>{let n=0;const st=()=>window.grid.canUndo?.();for(;n<600&&st();n++){window.grid.undo();await new Promise(r=>setTimeout(r,8))}return n})
   await wait(300)
   const diff=await ev(i=>{const a=JSON.parse(i),b=JSON.parse(JSON.stringify(window.rows()));if(JSON.stringify(a)===JSON.stringify(b))return null;const o=[a.length+'→'+b.length];b.forEach((r,j)=>{if(JSON.stringify(r)!==JSON.stringify(a[j])&&o.length<4)o.push(JSON.stringify(a[j])+' / '+JSON.stringify(r))});return o},init)
   console.log(`[${u.fw}] ${mode} s${seed}: undo ${n} 回 ${diff?'最初と違う '+diff.join('\n   '):'最初に戻った'}`);if(diff)console.log('  操作',trail.join(' '))
  }catch(e){console.log(`[${u.fw}] ${mode} s${seed} 例外 ${e.message.slice(0,200)} ${trail.slice(-5)}`)}
 }
})