// Mantine の Modal の中の小さな表(明細行。行単位の編集)
import { useState } from 'react'
import { Button, Group, Modal, Text, useComputedColorScheme } from '@mantine/core'
import {
  SpreadsheetGrid,
  numberFormatter,
  type GridColumn,
  type GridRowValidationResult,
} from '@ishibashi0112/spreadsheet-grid'

type Line = { id: number; code: string; name: string; qty: number | null; price: number | null }

const initialLines: Line[] = [
  { id: 1, code: 'P-1001', name: 'ステンレスボルト M8', qty: 200, price: 35 },
  { id: 2, code: 'P-1002', name: '六角ナット M8', qty: 200, price: 12 },
  { id: 3, code: 'P-2040', name: '平座金 8mm', qty: 400, price: 4 },
  { id: 4, code: 'P-3300', name: '防振ゴム 50×50', qty: 16, price: 820 },
  { id: 5, code: 'P-5005', name: '取付金具(L 型)', qty: 32, price: 260 },
]

const lineColumns: GridColumn<Line>[] = [
  { key: 'code', title: '品番', width: 90, editable: false },
  { key: 'name', title: '品名', width: 180 },
  { key: 'qty', title: '数量', width: 80, align: 'right', editor: { type: 'number', min: 0 } },
  { key: 'price', title: '単価', width: 90, align: 'right', editor: { type: 'number', min: 0 }, valueFormatter: numberFormatter() },
]

const validateLine = (row: Line): GridRowValidationResult => {
  if (!row.name) return { name: '品名は必須です' }
  if (!row.qty) return { qty: '数量を入れてください' }
  return undefined
}

declare global {
  interface Window {
    __dialogLog: { type: string; data?: unknown }[]
  }
}
window.__dialogLog ??= []

export function DetailDialog({ opened, onClose }: { opened: boolean; onClose: () => void }) {
  const [lines, setLines] = useState(initialLines)
  const scheme = useComputedColorScheme('light')
  return (
    <Modal opened={opened} onClose={onClose} title="受注明細(J-260001)" size="lg" data-testid="detail-modal">
      <Text size="xs" c="dimmed" mb="xs">
        行をダブルクリックで編集。Enter で保存、Esc で取消。
      </Text>
      <SpreadsheetGrid
        rows={lines}
        columns={lineColumns}
        onRowsChange={(next) => {
          window.__dialogLog.push({ type: 'onRowsChange', data: next })
          setLines(next)
        }}
        rowKeyGetter={(row) => row.id}
        theme={scheme}
        editMode="row"
        validateRow={validateLine}
        onRowEditStop={(p) => window.__dialogLog.push({ type: 'onRowEditStop', data: { reason: p.reason, changed: p.changed } })}
        showTopBar={false}
        height={220}
        ariaLabel="明細"
      />
      <Group justify="flex-end" mt="md">
        <Button variant="default" onClick={onClose} data-testid="dialog-close">
          閉じる
        </Button>
      </Group>
    </Modal>
  )
}
