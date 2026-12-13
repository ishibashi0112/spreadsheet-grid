// 最小再現: ダイアログの中の行単位の編集で、帯の「保存」「取消」にフォーカスがあるときの Esc
// ?kind=mantine(既定)/ native(<dialog>.showModal())
import { StrictMode, useEffect, useRef, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { MantineProvider, Modal, Button } from '@mantine/core'
import '@mantine/core/styles.css'
import { SpreadsheetGrid, type GridColumn } from '@ishibashi0112/spreadsheet-grid'
import '@ishibashi0112/spreadsheet-grid/style.css'

type Row = { id: number; name: string; qty: number; ok: boolean }
const columns: GridColumn<Row>[] = [
  { key: 'name', title: '品名', width: 160 },
  { key: 'qty', title: '数量', width: 90, editor: { type: 'number' } },
  { key: 'ok', title: '済', width: 60, editor: { type: 'checkbox' } },
]
declare global { interface Window { __ev: string[] } }
window.__ev = []
function Grid() {
  const [rows, setRows] = useState<Row[]>([{ id: 1, name: 'ボルト', qty: 2, ok: false }, { id: 2, name: 'ナット', qty: 3, ok: true }])
  return (
    <SpreadsheetGrid
      rows={rows}
      columns={columns}
      rowKeyGetter={(r) => r.id}
      onRowsChange={setRows}
      editMode="row"
      onRowEditStop={(p) => window.__ev.push('stop:' + p.reason)}
      height={160}
    />
  )
}
function App() {
  const kind = new URLSearchParams(location.search).get('kind') ?? 'mantine'
  const [opened, setOpened] = useState(true)
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    if (kind !== 'native') return
    const d = ref.current!
    d.showModal()
    const onClose = () => window.__ev.push('dialog:close')
    d.addEventListener('close', onClose)
    return () => d.removeEventListener('close', onClose)
  }, [kind])
  if (kind === 'native') return <dialog ref={ref} id="dlg" style={{ width: 400 }}><Grid /></dialog>
  return (
    <>
      <Button onClick={() => setOpened(true)}>開く</Button>
      <Modal opened={opened} onClose={() => { window.__ev.push('dialog:close'); setOpened(false) }} title="明細">
        <Grid />
      </Modal>
    </>
  )
}
createRoot(document.getElementById('root')!).render(<StrictMode><MantineProvider><App /></MantineProvider></StrictMode>)
