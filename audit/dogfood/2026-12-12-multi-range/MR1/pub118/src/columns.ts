import { numberFormatter, type GridColumn } from '@ishibashi0112/spreadsheet-grid'
import { ACCOUNTS, DEPTS, TAX_TYPES, type Expense } from './data'

const yen = numberFormatter()

export const expenseColumns: GridColumn<Expense>[] = [
  { key: 'id', title: '申請番号', width: 110, pinned: 'left', editable: false, filterType: 'text' },
  { key: 'applicant', title: '申請者', width: 120, filterType: 'text' },
  {
    key: 'dept',
    title: '部署',
    width: 140,
    editor: { type: 'select', options: DEPTS.map((d) => ({ value: d, label: d })) },
    filterType: 'select',
  },
  { key: 'date', title: '日付', width: 130, editor: { type: 'date' }, filterType: 'date' },
  {
    key: 'account',
    title: '科目',
    width: 130,
    editor: { type: 'select', options: ACCOUNTS.map((a) => ({ value: a, label: a })) },
    filterType: 'select',
  },
  {
    key: 'amount',
    title: '金額',
    width: 120,
    align: 'right',
    editor: { type: 'number' },
    valueFormatter: yen,
    filterType: 'number',
    validate: ({ value }) => (value == null || value === '' || Number(value) >= 0 ? true : '金額は 0 以上で入力してください'),
    validationMode: 'reject',
  },
  {
    key: 'taxType',
    title: '税区分',
    width: 110,
    editor: { type: 'select', options: TAX_TYPES.map((t) => ({ value: t.value, label: t.label })), clipboard: 'label' },
    valueFormatter: ({ value }) => TAX_TYPES.find((t) => t.value === value)?.label ?? String(value ?? ''),
    filterType: 'select',
    filterOptions: TAX_TYPES.map((t) => ({ value: t.value, label: t.label })),
  },
  { key: 'approved', title: '承認', width: 70, editor: { type: 'checkbox' }, align: 'center' },
  { key: 'note', title: '備考', width: 180, pinned: 'right', filterType: 'text' },
]
