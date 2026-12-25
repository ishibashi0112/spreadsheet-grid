const { open, done } = require('./lib.cjs')
;(async()=>{ const S={
 '日付を開いて閉じる':['',async(h,c)=>{ await c(1,'start').dblclick(); await h.wait(300); await h.page.keyboard.press('Escape') }],
 '日付を開いてスクロール':['',async(h,c)=>{ await c(1,'start').dblclick(); await h.wait(300); await h.page.mouse.move(300,300); await h.page.mouse.wheel(0,100) }],
 '日付を開いて選ぶ':['',async(h,c)=>{ await c(1,'start').dblclick(); await h.wait(300); await h.page.keyboard.type('2026-03-04'); await h.page.keyboard.press('Enter') }],
 '日付を開いて列を外す':['',async(h,c)=>{ await c(1,'start').dblclick(); await h.wait(300); await h.ev(()=>{T.setC(x=>x.filter(y=>y.key!=='start'));T.flush()}) }],
 '複数選択を開いて選ぶ':['',async(h,c)=>{ await c(1,'tags').dblclick(); await h.wait(300); await h.page.keyboard.press('ArrowDown'); await h.page.keyboard.press('Space'); await h.page.keyboard.press('Enter') }],
 '複数選択を開いて列を外す':['',async(h,c)=>{ await c(1,'tags').dblclick(); await h.wait(300); await h.ev(()=>{T.setC(x=>x.filter(y=>y.key!=='tags'));T.flush()}) }],
 '複数選択を開いて列を作り直す':['',async(h,c)=>{ await c(1,'tags').dblclick(); await h.wait(300); await h.ev(()=>{T.setC(x=>x.map(y=>({...y,editor:y.editor&&{...y.editor,options:y.editor.options?.slice()}})));T.flush()}) }],
 'getRowHeight で density':['rh=1',async(h)=>{ await h.ev(()=>{T.grid.scrollToBottom?.();}); await h.wait(200); await h.ev(()=>{T.setD('compact');T.flush()}) }],
 'getRowHeight で density(上端)':['rh=1',async(h)=>{ await h.ev(()=>{T.setD('compact');T.flush()}) }],
 '行の編集で保存':['row=1',async(h,c)=>{ await c(1,'name').dblclick(); await h.page.keyboard.type('Q'); await h.page.keyboard.press('Enter') }],
 '行の編集で別の行の差し替え':['row=1',async(h,c)=>{ await c(1,'name').dblclick(); await h.page.keyboard.type('Q'); await h.ev(()=>{T.setRows(x=>x.slice(3));T.flush()}) }],
 '行の編集で列を作り直す':['row=1',async(h,c)=>{ await c(1,'name').dblclick(); await h.page.keyboard.type('Q'); await h.ev(()=>{T.setC(x=>x.map(y=>({...y})));T.flush()}) }],
 '行の編集で密度':['row=1',async(h,c)=>{ await c(1,'name').dblclick(); await h.ev(()=>{T.setD('compact');T.flush()}) }],
 '行の編集でグループを閉じる':['row=1&grp=1',async(h,c)=>{ await h.ev(()=>{T.grid.expandAllGroups()}); await h.wait(100); await h.page.locator('#main .ssg-body-row[data-row-key] [data-ssg-col-key=name]').first().dblclick(); await h.ev(()=>{T.grid.collapseAllGroups();T.flush()}) }] }
 for(const [k,[q,f]] of Object.entries(S)){ const h=await open('t=warn&'+q,{prod:false,page:'ext.html'}); h.page.setDefaultTimeout(3000); const c=(i,k)=>h.page.locator(`#main .ssg-body-row[data-row-key] [data-ssg-col-key=${k}]`).nth(i); let e=''; try{ await f(h,c) }catch(x){ e=x.message.slice(0,100) } await h.wait(300); console.log(k,e,[...new Set(h.cons.map(x=>x[2].replace(/\s+/g,' ').slice(0,210)))].map(x=>'\n    '+x).join('')||'— なし'); await h.close() } await done()})()