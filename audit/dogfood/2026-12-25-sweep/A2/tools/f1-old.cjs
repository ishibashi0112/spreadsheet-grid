// enableRangeSelection={false}: キーボードの範囲・その後のクリック
require('./lib-old.cjs').run(async u => { const { mount, cell, click, key, ev, sel, act } = u
 const blank = () => ev(() => window.rows().filter(r => r.name === '').length)
 await mount('{enableRangeSelection:false}')
 await click(1,'name'); await key('Control+a'); console.log('Ctrl+A', await sel()); await click(5,'name'); console.log('5 行目を押した後 active', await act(), 'sel', await sel(), '塗り', await u.page.locator('.ssg-selection-overlay').count(), 'aria-selected', await u.page.locator('[aria-selected=true]').count())
 await u.page.screenshot({path:'/tmp/audit28/a2/f1-'+u.fw+'.png'}); await key('Delete'); console.log('Delete 後に空の品名', await blank())
 await mount('{enableRangeSelection:false}'); await click(1,'name'); await key('Shift+ArrowDown','Shift+ArrowDown'); await click(7,'name'); console.log(await act(), await sel()); await key('Delete'); console.log('空', await ev(()=>window.rows().map((r,i)=>r.name===''?i:-1).filter(i=>i>=0)))
 await mount('{enableRangeSelection:false}'); await u.head('name').click(); await click(7,'code'); console.log('見出し→別セル', await act(), await sel()); await key('Delete'); console.log('空の品名', await blank(), await ev(()=>window.rows()[7].code))
 await mount('{enableRangeSelection:false}'); await u.head('name').click(); await click(7,'code'); await key('ArrowDown'); console.log('矢印の後', await act(), await sel())
 await mount('{enableRangeSelection:false}'); await u.head('name').click(); await click(7,'code'); await u.clip('P'); await key('Control+v'); await u.wait(100); console.log('貼り付け', await ev(()=>[window.rows()[7].code, window.rows().filter(r=>r.name==='P').length, window.rows().findIndex(r=>r.name==='P'||r.code==='P')]))
})