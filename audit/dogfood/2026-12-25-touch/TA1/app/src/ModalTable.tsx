import { useEffect, useState } from 'react'
import { Button, Modal, useComputedColorScheme } from '@mantine/core'
import { SpreadsheetGrid, type GridColumn, type SpreadsheetGridHandle } from '@ishibashi0112/spreadsheet-grid'

type Extra = { id: number; item: string; qty: number | null; note: string }
const COLUMNS: GridColumn<Extra>[] = [
  { key: 'item', title: '品名', width: 130 },
  { key: 'qty', title: '数', width: 80, align: 'right', editor: { type: 'number', min: 0 } },
  { key: 'note', title: '場所', width: 140 },
]
const extraApi: { rows: Extra[]; grid: SpreadsheetGridHandle<Extra> | null } = { rows: [], grid: null }
declare global {
  interface Window {
    extra: typeof extraApi
  }
}
window.extra = extraApi
const keepHandle = (grid: SpreadsheetGridHandle<Extra> | null) => {
  extraApi.grid = grid
}

export function ModalTable({ opened, onClose }: { opened: boolean; onClose: () => void }) {
  const scheme = useComputedColorScheme('light')
  const [rows, setRows] = useState<Extra[]>(() =>
    Array.from({ length: 12 }, (_, i) => ({ id: i, item: `棚の外の品 ${i + 1}`, qty: i + 1, note: i % 3 === 0 ? '通路' : '' })),
  )
  useEffect(() => {
    extraApi.rows = rows
  })
  return (
    <Modal opened={opened} onClose={onClose} title="棚の外にあった品" size="lg">
      <SpreadsheetGrid
        ref={keepHandle}
        rows={rows}
        onRowsChange={setRows}
        columns={COLUMNS}
        rowKeyGetter={(row) => row.id}
        createRow={() => ({ id: Math.random(), item: '', qty: null, note: '' })}
        height={300}
        theme={scheme}
        touch
        fillHandle
        enableContextMenu="standard"
      />
      <Button mt="sm" fullWidth onClick={onClose}>
        閉じる
      </Button>
    </Modal>
  )
}
