// AA1 倉庫の在庫(React の全部入り・Mantine 9)。サイトのガイドと API リファレンスだけを見て書いた。
//   マウスを使えない人が、検索 → 直す → 並べ替え → 埋める → 行を動かす → 選んで発注、までを一通り行う。
import { useRef, useState } from 'react'
import { ActionIcon, Badge, Button, Group, Modal, Stack, Text, TextInput, Title } from '@mantine/core'
import {
  SpreadsheetGrid,
  numberFormatter,
  type GridColumn,
  type SpreadsheetGridHandle,
} from '@ishibashi0112/spreadsheet-grid'
import '@ishibashi0112/spreadsheet-grid/style.css'
import '@ishibashi0112/spreadsheet-grid/themes/mantine.css'

export type Item = { id: number; code: string; name: string; qty: number | null; status: string; due: string; memo: string }
const STATUS = ['販売中', '入荷待ち', '販売終了']
const NAMES = ['六角ボルト', '平座金', 'ばね座金', '皿ねじ', 'ナット', 'リベット', '割ピン', 'スペーサー']
export const makeItems = (n: number): Item[] =>
  Array.from({ length: n }, (_, i) => ({
    id: i + 1,
    code: `P-${String(i + 1).padStart(4, '0')}`,
    name: `${NAMES[i % NAMES.length]} M${3 + (i % 9)}`,
    qty: (i * 37) % 500,
    status: STATUS[i % 3]!,
    due: `2027-0${1 + (i % 9)}-1${i % 9}`,
    memo: i % 5 === 0 ? 'この品は棚の奥にあるので、出すときは台車を使ってください' : '',
  }))

function Table({ rows, setRows, onOrder, compact }: { rows: Item[]; setRows: (rows: Item[]) => void; onOrder: (item: Item) => void; compact?: boolean }) {
  const ref = useRef<SpreadsheetGridHandle<Item>>(null)
  const [columns, setColumns] = useState<GridColumn<Item>[]>(() => [
    { key: 'code', title: '品番', width: 110, pinned: 'left', filterType: 'text' },
    { key: 'name', title: '品名', width: 180, editable: true, filterType: 'text' },
    {
      key: 'qty', title: '在庫数', width: 110, align: 'right', editable: true, filterType: 'number',
      editor: { type: 'number', min: 0, integer: true }, valueFormatter: numberFormatter(),
    },
    {
      key: 'status', title: '状態', width: 130, editable: true, filterType: 'set',
      editor: { type: 'select', options: STATUS.map((value) => ({ value, label: value })) },
      renderCell: ({ row }) => <Badge variant="default" leftSection={<span aria-hidden="true">{row.status === '販売中' ? '●' : row.status === '入荷待ち' ? '▲' : '×'}</span>}>{row.status}</Badge>,
    },
    { key: 'due', title: '入荷日', width: 130, editable: true, editor: { type: 'date' }, filterType: 'dateSet' },
    { key: 'memo', title: '備考', width: 160, editable: true, filterType: 'text' },
    {
      key: 'order', title: '発注', width: 80, pinned: 'right',
      renderCell: ({ row }) => (
        <ActionIcon variant="default" tabIndex={-1} aria-label={`${row.name} を発注`} onClick={() => onOrder(row)}>
          <span aria-hidden="true">＋</span>
        </ActionIcon>
      ),
    },
  ])
  ;(window as unknown as { grid: unknown }).grid = ref
  return (
    <SpreadsheetGrid
      ref={ref}
      ariaLabel="在庫の一覧"
      columns={columns}
      onColumnsChange={setColumns}
      rows={rows}
      onRowsChange={setRows}
      rowKeyGetter={(row) => row.id}
      createRow={() => ({ id: Math.max(...rows.map((r) => r.id)) + 1, code: '', name: '', qty: null, status: '販売中', due: '', memo: '' })}
      height={compact ? 320 : 460}
      enableRowSelection
      enableRowDrag
      enableGlobalFilter
      fillHandle
      find
      trackChanges
      totalRow
      enableContextMenu="standard"
      enableUndoRedo
    />
  )
}

export function App() {
  const [rows, setRows] = useState(() => makeItems(200))
  const [ordered, setOrdered] = useState<string[]>([])
  const [open, setOpen] = useState(false)
  ;(window as unknown as { rows: Item[]; ordered: string[] }).rows = rows
  ;(window as unknown as { rows: Item[]; ordered: string[] }).ordered = ordered
  const orderChecked = () => {
    const grid = (window as unknown as { grid: { current: SpreadsheetGridHandle<Item> | null } }).grid.current
    const checked = grid?.getSelectedRowData() ?? []
    setOrdered(checked.map((row) => row.code))
  }
  return (
    <Stack p="md" component="main">
      <Title order={1} size="h3">在庫の一覧</Title>
      <Group align="end">
        <TextInput label="担当者" placeholder="名前" />
        <Button variant="default" onClick={() => setOpen(true)}>別の画面で開く</Button>
      </Group>
      <Table rows={rows} setRows={setRows} onOrder={(item) => setOrdered([item.code])} />
      <Group>
        <Button color="blue.8" onClick={orderChecked}>選んだ品を発注</Button>
        <Text role="status">{ordered.length === 0 ? '' : `発注: ${ordered.join('、')}`}</Text>
      </Group>
      <Modal opened={open} onClose={() => setOpen(false)} title="在庫(小さい画面)" size="lg" closeButtonProps={{ 'aria-label': '閉じる' }}>
        <Table rows={rows} setRows={setRows} onOrder={(item) => setOrdered([item.code])} compact />
      </Modal>
    </Stack>
  )
}