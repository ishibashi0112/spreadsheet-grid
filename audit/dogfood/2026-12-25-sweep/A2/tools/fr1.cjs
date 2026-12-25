require('./lib.cjs').run(async u => { const { mount, cell, click, key, ev, act } = u
 const c=async()=>[(await cell(1,'name').getAttribute('class')), await act()]
 await mount('{canEditCell:(r,c,row)=>row.id!==2,dimReadOnlyCells:true}'); console.log(await c()); await click(1,'name'); console.log(await c()); await key('Enter'); console.log(await c()); console.log(await ev(()=>document.querySelector('.ssg-cell-editor,input.ssg-editor')?.className))
})