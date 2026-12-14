import { createGridAskRequest } from '@ishibashi0112/spreadsheet-grid-core'
const req = createGridAskRequest({ columns: [{key:'region',title:'地域',filterType:'select', editor:{type:'select',options:[{value:'関東',label:'関東'}]}},{key:'rank',title:'ランク',filterType:'set',filterOptions:[{value:'S',label:'S'}]},{key:'annualSales',title:'売上',filterType:'number'}], state: { version:2, columnWidths:{}, filters:{globalText:'',columnFilters:{}}, sort:[] }, text: '関東の S ランク' })
console.log(JSON.stringify(req.schema, null, 1).slice(0, 6000))
