import { createGridAskRequest } from '@ishibashi0112/spreadsheet-grid-core'
const req = createGridAskRequest({ columns: [{ key: 'area', title: '地域', filterType: 'set', filterOptions: [{value:'関東',label:'関東'}] }, { key: 'amount', title: '金額', filterType: 'numberSet' }], text: '関東だけ', state: { version: 2, columnWidths: {}, filters: { globalText: '', columnFilters: {} }, sort: [] } })
console.log(JSON.stringify(req.schema, null, 1).slice(0, 4000))
