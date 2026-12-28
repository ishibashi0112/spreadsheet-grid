// ほかの表と SpreadsheetGrid の、最初に読む JS の大きさを同じ条件で測る(使い方は同じフォルダの README.md)。
//   node measure.mjs <各社の表を npm で入れたフォルダ>
// 数え方は scripts/measure-size.mjs と同じ: 入口から静的な import でたどれるチャンクをつないで gzip(9)、KB = 1024。
import { createRequire } from 'node:module'
import { resolve } from 'node:path'
import { gzipSync } from 'node:zlib'

const appDir = resolve(process.argv[2] ?? '.')
const { build } = createRequire(resolve(appDir, 'package.json'))('esbuild')

// AG Grid で選んだ部品。agSmallC + agSmallE = うちの standardFeatures に近い形、agSameE = うちの全部入りに近い形
const agSmallC = 'ClientSideRowModelModule,TextEditorModule,NumberEditorModule,SelectEditorModule,DateEditorModule,CheckboxEditorModule,TextFilterModule,NumberFilterModule,DateFilterModule,QuickFilterModule,UndoRedoEditModule,RowSelectionModule,CsvExportModule,ColumnAutoSizeModule,TooltipModule,CellStyleModule,RowStyleModule'
const agSmallE = 'CellSelectionModule,ClipboardModule,ColumnMenuModule,ColumnsToolPanelModule,FiltersToolPanelModule,SetFilterModule,RowNumbersModule,StatusBarModule'
const agSameE = 'CellSelectionModule,ClipboardModule,ColumnMenuModule,ContextMenuModule,ColumnsToolPanelModule,FiltersToolPanelModule,SetFilterModule,MultiFilterModule,AdvancedFilterModule,StatusBarModule,RowGroupingModule,TreeDataModule,MasterDetailModule,ServerSideRowModelModule,FindModule,RowNumbersModule,BatchEditModule,RichSelectModule,NotesModule'
const C = {
 'ours full': "export { SpreadsheetGrid } from '@ishibashi0112/spreadsheet-grid'",
 'ours lazy': "export { SpreadsheetGrid } from '@ishibashi0112/spreadsheet-grid/lazy'",
 'ours standard': "import { createSpreadsheetGrid, standardFeatures } from '@ishibashi0112/spreadsheet-grid/lite'; export const G = createSpreadsheetGrid({ features: standardFeatures })",
 'ours lite': "import { createSpreadsheetGrid } from '@ishibashi0112/spreadsheet-grid/lite'; export const G = createSpreadsheetGrid({ features: {} })",
 'ag minimal (ClientSideRowModel only)': "import { ModuleRegistry, ClientSideRowModelModule } from 'ag-grid-community'; ModuleRegistry.registerModules([ClientSideRowModelModule]); export { AgGridReact } from 'ag-grid-react'",
 'ag community picks (edit/filter/undo/csv)': `import { ModuleRegistry, ${agSmallC} } from 'ag-grid-community'; ModuleRegistry.registerModules([${agSmallC}]); export { AgGridReact } from 'ag-grid-react'`,
 'ag = our standard (ent picks)': `import { ModuleRegistry, ${agSmallC} } from 'ag-grid-community'; import {${agSmallE}} from 'ag-grid-enterprise'; ModuleRegistry.registerModules([${agSmallC},${agSmallE}]); export { AgGridReact } from 'ag-grid-react'`,
 'ag AllCommunity': "import { ModuleRegistry, AllCommunityModule } from 'ag-grid-community'; ModuleRegistry.registerModules([AllCommunityModule]); export { AgGridReact } from 'ag-grid-react'",
 'ag AllCommunity + same features (ent picks)': `import { ModuleRegistry, AllCommunityModule } from 'ag-grid-community'; import {${agSameE}} from 'ag-grid-enterprise'; ModuleRegistry.registerModules([AllCommunityModule,${agSameE}]); export { AgGridReact } from 'ag-grid-react'`,
 'ag AllEnterprise (no charts)': "import { ModuleRegistry } from 'ag-grid-community'; import { AllEnterpriseModule } from 'ag-grid-enterprise'; ModuleRegistry.registerModules([AllEnterpriseModule]); export { AgGridReact } from 'ag-grid-react'",
 'mui free': "export { DataGrid } from '@mui/x-data-grid'",
 'mui free w/o material': ["export { DataGrid } from '@mui/x-data-grid'", ['@mui/material','@emotion/*','@mui/material/*','@mui/system','@mui/system/*']],
 'mui pro': "export { DataGridPro } from '@mui/x-data-grid-pro'",
 'mui premium': "export { DataGridPremium } from '@mui/x-data-grid-premium'",
 'handsontable all': "import { registerAllModules } from 'handsontable/registry'; registerAllModules(); export { HotTable } from '@handsontable/react-wrapper'",
 'handsontable base (no plugins)': "export { HotTable } from '@handsontable/react-wrapper'",
 'glide': "export { DataEditor } from '@glideapps/glide-data-grid'",
 'rdg': "export { DataGrid } from 'react-data-grid'",
 'tanstack table+virtual': "export * from '@tanstack/react-table'; export * from '@tanstack/react-virtual'",
}
const kb=b=>(b/1024).toFixed(1)
for (const [n,v] of Object.entries(C)) {
  const [code, ext=[]] = Array.isArray(v)?v:[v]
  try {
  const r = await build({ stdin:{contents:code,resolveDir:appDir,loader:'js'}, bundle:true, minify:true, format:'esm', splitting:true, write:false, outdir:'/tmp/out', metafile:true, logLevel:'silent', external:['react','react-dom','react/*','react-dom/*',...ext], define:{'process.env.NODE_ENV':'"production"','import.meta.env.DEV':'false'}, loader:{'.css':'css'} })
  const outs=r.metafile.outputs, key=k=>k.replace(/^.*tmp\/out\//,'')
  const init=new Set(); const walk=k=>{ if(init.has(k))return; init.add(k); for(const i of outs[k].imports) if(i.kind==='import-statement'&&outs[i.path]) walk(i.path)}
  walk(Object.keys(outs).find(k=>outs[k].entryPoint==='<stdin>'))
  const by=k=>r.outputFiles.find(f=>f.path.split('/').pop()===k.split('/').pop()).contents
  const jsKeys=Object.keys(outs).filter(k=>k.endsWith('.js')); const cat=ks=>Buffer.concat(ks.map(k=>Buffer.from(by(k))))
  const gz=b=>b.length?gzipSync(b,{level:9}).length:0
  const js=gz(cat(jsKeys.filter(k=>init.has(k)))), raw=cat(jsKeys.filter(k=>init.has(k))).length, lazy=gz(cat(jsKeys.filter(k=>!init.has(k)))), css=gz(cat(Object.keys(outs).filter(k=>k.endsWith('.css'))))
  console.log(n.padEnd(48), kb(js).padStart(7), 'raw',kb(raw).padStart(7),'lazy',kb(lazy).padStart(6),'css',kb(css))
  } catch(e){ console.log(n,'ERR',e.errors?.slice(0,3).map(x=>x.text)??e.message)}
}