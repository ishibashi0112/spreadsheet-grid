const T=require('./lz.cjs')
const F={changeTracking:'changeTracking',rowEdit:'rowEdit',validateRow:'rowEdit',treeData:'treeData',labelRow:'labelRow',pagination:'pagination',newRow:'newRow',totalRow:'totalRow',cellNotes:'cellNotes',serverSide:'serverSide',contextMenu:'contextMenu',editors:'(dateTimeEditors|selectSearch)'}
const only=process.argv[2]?.split(',')
const edit=async(p,row,col,txt)=>{const c=p.locator('.ssg-root [data-row-key="'+row+'"]').locator('text='+txt).first();}
;(async()=>{for(const [f,re] of Object.entries(F)){if(only&&!only.includes(f))continue;for(const mode of ['ok','abort','404']){
 await T('lazy','case=Fail&f='+f,async p=>{await p.waitForTimeout(1500);
  const o=await p.evaluate(()=>{const r=[...document.querySelectorAll('.ssg-root')].find(r=>!r.closest('[inert]'));return{crash:document.querySelector('#crashed')?.textContent??null,表:!!r,骨組み:!!document.querySelector('[inert] .ssg-root'),行数:r?.querySelectorAll('[data-row-key]').length,先頭3:[...new Set([...(r?.querySelectorAll('[data-row-key]')??[])].map(x=>x.textContent))].slice(0,5),empty:r?.querySelector('[class*=empty]')?.textContent}});
  if(!o.表)return o
  // 数の列(3 列目)の 1 行目を 99 に打ち替えて Enter
  const cell=async(i,j)=>{const b=await p.evaluate(([i,j])=>{const h=window.ref.current;h.selectCell(i,j);h.focus();return 1},[i,j]);await p.waitForTimeout(80)}
  if(['changeTracking','rowEdit','validateRow'].includes(f)){await cell(0,2);await p.keyboard.type('99');await p.keyboard.press('Enter');await p.waitForTimeout(150);await p.evaluate(()=>window.ref.current.selectCell(3,1));await p.waitForTimeout(300);
   o.数=await p.evaluate(()=>window.rows()[0].qty);o.changes=await p.evaluate(()=>window.ref.current.getChanges().cellCount)}
  if(f=='labelRow'){await cell(0,1);await p.keyboard.type('X');await p.keyboard.press('Enter');await p.waitForTimeout(200);o.見出し=await p.evaluate(()=>window.rows()[0].name);o.csv=await p.evaluate(()=>window.ref.current.exportCsv().split('\n').slice(0,3))}
  if(f=='editors'){await cell(0,2);await p.keyboard.press('F2');await p.waitForTimeout(300);o.editor=await p.evaluate(()=>document.activeElement.outerHTML.slice(0,160));await p.keyboard.press('Escape');await cell(0,3);await p.keyboard.press('F2');await p.waitForTimeout(300);o.editor2=await p.evaluate(()=>document.activeElement.outerHTML.slice(0,160));}
  if(f=='contextMenu'){await p.locator('.ssg-root [data-row-key]').nth(3).click({button:'right'});await p.waitForTimeout(400);o.menu=await p.locator('[role=menu]').count()}
  o.log=await p.evaluate(()=>window.log);return o},{before:async p=>{if(mode!='ok')await p.route(new RegExp('/assets/'+re+'-[^/]*\\.js'),r=>mode=='abort'?r.abort():r.fulfill({status:404,contentType:'text/html',body:'<html>404</html>'}))}});console.log('   ^',mode)}}})()
