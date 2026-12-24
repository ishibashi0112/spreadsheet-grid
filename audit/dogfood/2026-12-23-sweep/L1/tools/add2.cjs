const T=require('./lz.cjs')
const act=p=>p.evaluate(()=>({sel:window.ref.current.getSelection()?.start??null,act:window.ref.current.getActiveCell(),undo:window.ref.current.canUndo(),top:window.ref.current.getScrollPosition().top}))
;(async()=>{for(const v of ['full','lazy']){
 await T(v,'case=Add&x=findbtn',async p=>{await T.ready(p);await p.click('#find');await p.waitForTimeout(800);const a=await p.locator('.ssg-find-bar').count();await p.click('#find');await p.waitForTimeout(300);return{一回目:a,二回目:await p.locator('.ssg-find-bar').count()}})
 for(const [n,x] of Object.entries({totalRow:'{totalRow:true}',autoHeight:'{autoHeight:true}',notes:'{cellNotes:[],onCellNotesChange(){}}'}))
 await T(v,'case=Add&x='+n,async p=>{await T.ready(p);await p.evaluate(()=>{const h=window.ref.current;h.selectCell(2,1);h.focus()});await p.keyboard.type('New');await p.keyboard.press('Enter');await p.waitForTimeout(150);
  await p.evaluate(()=>window.ref.current.setScrollPosition({top:400}));await p.waitForTimeout(100);const b=await act(p);
  await p.evaluate(x=>{x==='GRP'?window.grp(true):window.add(eval('('+x+')'))},x);if(process.env.Z){await p.keyboard.type('Z')}await p.waitForTimeout(1300);
  const ed=await p.evaluate(()=>({編集:/INPUT|TEXTAREA/.test(document.activeElement.nodeName)?document.activeElement.value:null}));await p.keyboard.press('Escape');await p.waitForTimeout(150);const a=await act(p);await p.keyboard.press('Control+z');await p.waitForTimeout(200);
  return JSON.stringify({前:b,後:a,...ed,z後:await p.evaluate(()=>window.ref.current.getRow(3).name),log:(await p.evaluate(()=>window.log)).length})},{before:p=>p.route(/assets\/(?!index)[^/]*\.js/,async r=>{await new Promise(x=>setTimeout(x,process.env.Z?600:0));r.continue()})})
}})()
