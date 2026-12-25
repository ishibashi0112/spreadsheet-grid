require('./lib.cjs').run(async u => { const { mount, ev } = u
 const m=()=>ev(()=>({head:[...document.querySelectorAll('.ssg-header-cell[data-ssg-col-key]')].map(e=>e.dataset.ssgColKey+':'+Math.round(e.getBoundingClientRect().width)),cells:document.querySelectorAll('.ssg-body-row[data-row-index="0"] .ssg-body-cell').length,st:JSON.stringify(window.grid.getState().columnWidths)}))
 await mount("{columns:h.mkCols().slice(0,5).map(({width,...c})=>c)}"); console.log('全列 width 無し', JSON.stringify(await m()), u.errs)
 await u.page.screenshot({path:`/tmp/audit28/a2/nowidth-${u.fw}.png`})
 await mount("{columns:h.mkCols().slice(0,5).map(({width,...c},i)=>i===1?c:{...c,width})}"); console.log('1 列だけ', JSON.stringify(await m()), u.errs)
 await mount("{columns:h.mkCols().slice(0,5).map(({width,...c})=>c),columnGroups:[{key:'g',title:'G',children:['name','qty']}]}"); console.log('グループ', JSON.stringify(await m()), u.errs)
})