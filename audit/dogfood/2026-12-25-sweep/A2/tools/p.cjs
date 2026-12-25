require('./lib.cjs').run(async u => { const { mount, cell, click, key, ev, sel, page } = u
 await mount('{canEditCell:(r,c,row)=>row.id!==2}'); console.log(await cell(1,'name').getAttribute('class'), await cell(1,'memo').getAttribute('class'), await cell(2,'memo').getAttribute('class'))
 await mount('{enableRangeSelection:false}'); 
 await cell(1,'name').hover(); await page.mouse.down(); await cell(3,'qty').hover(); await page.mouse.up(); console.log('drag', await sel())
 await click(1,'name'); await click(3,'qty',{modifiers:['Shift']}); console.log('shiftclick', await sel())
 await click(1,'name'); await key('Shift+ArrowDown','Shift+ArrowRight'); console.log('shift arrow', await sel()); await key('Delete'); console.log(await ev(()=>window.rows().slice(1,3).map(r=>[r.name,r.qty])))
 await click(1,'name'); await key('Control+a'); console.log('ctrl a', await sel())
 await click(1,'name'); await key('Shift+Space'); console.log('shift space', await sel())
 await click(1,'name'); await u.head('name').click(); console.log('head', await sel())
 await page.locator('.ssg-body-row[data-row-index="1"] .ssg-row-header-cell').first().click(); console.log('rowhead', await sel())
})