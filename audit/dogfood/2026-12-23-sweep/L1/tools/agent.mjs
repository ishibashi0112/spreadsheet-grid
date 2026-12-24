import { createGridAgentTools } from '../P1/node_modules/@ishibashi0112/spreadsheet-grid/dist/ai.js'
const t=createGridAgentTools({grid:{current:null},columns:[{key:'a',title:'A'}],name:'g',readRows:true})
try{console.log(JSON.stringify(await t.execute('g_get_view',{})))}catch(e){console.log('例外',String(e))}
