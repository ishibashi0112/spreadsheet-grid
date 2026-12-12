import { numberFormatter, type GridColumn } from '@ishibashi0112/spreadsheet-grid'
import { PREFECTURES, RANKS, type Customer } from './data'

const toOptions = (values: readonly string[]) => values.map((value) => ({ value, label: value }))

export function createCustomerColumns(opts: { serverSide: boolean }): GridColumn<Customer>[] {
  return [
    { key: 'code', title: '顧客コード', width: 120, pinned: 'left', editable: false, filterType: 'text' },
    { key: 'name', title: '会社名', width: 170, editable: true, filterType: 'text' },
    { key: 'contact', title: '担当者', width: 120, editable: true, filterType: 'text' },
    {
      key: 'prefecture',
      title: '都道府県',
      width: 110,
      editable: true,
      editor: { type: 'select', options: toOptions(PREFECTURES) },
      filterType: 'set',
      filterOptions: toOptions(PREFECTURES),
    },
    {
      key: 'rank',
      title: 'ランク',
      width: 80,
      editable: true,
      editor: { type: 'select', options: toOptions(RANKS) },
      filterType: 'set',
      filterOptions: toOptions(RANKS),
      ...(opts.serverSide
        ? {}
        : {
            conditionalFormat: {
              chips: { S: 'good', A: 'info', C: 'warning' },
            },
          }),
    },
    {
      key: 'creditLimit',
      title: '与信限度額',
      width: 130,
      align: 'right',
      editable: true,
      editor: { type: 'number', min: 0, step: 100000 },
      valueFormatter: numberFormatter(),
      filterType: 'number',
      validate: ({ value }) => (typeof value === 'number' && value > 100_000_000 ? '与信限度額は 1 億円までです' : true),
      validationMode: 'reject',
    },
    { key: 'sales', title: '年間売上', width: 130, align: 'right', editable: false, valueFormatter: numberFormatter(), filterType: 'number' },
    { key: 'lastDealAt', title: '最終取引日', width: 120, editable: true, editor: { type: 'date' }, filterType: 'date' },
    { key: 'memo', title: '備考', width: 200, editable: true, filterType: 'text' },
  ]
}
