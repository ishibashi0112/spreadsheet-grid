import { useEffect, useMemo, useRef, useState } from 'react'
import { Badge, Button, Group, MantineProvider, Modal, NumberInput, Stack, Text } from '@mantine/core'
import * as v from 'valibot'
import { toStandardJsonSchema } from '@valibot/to-json-schema'
import { SpreadsheetGrid, type GridColumn, type GridFilterContext, type SpreadsheetGridHandle } from '@ishibashi0112/spreadsheet-grid/lazy'
import { useGridAgentTools, type GridAgentConfirmRequest } from '@ishibashi0112/spreadsheet-grid/ai'
import { gridAskLocaleTextEn, localeTextEn } from '@ishibashi0112/spreadsheet-grid/locales/en'
import { findAiGaps } from '@ishibashi0112/spreadsheet-grid/testing'
import { PRIORITY, closeTickets, dataSource, queries, type Ticket } from './data'

const dark = new URLSearchParams(location.search).has('dark')
const olderThan = toStandardJsonSchema(v.object({ olderThan: v.pipe(v.number(), v.minValue(0), v.description('days')) }))

function AgeFilter({ ctx }: { ctx: GridFilterContext }) {
  return (
    <Stack w={220} gap="xs">
      <NumberInput label="Older than (days)" value={((ctx.draft as { olderThan: number } | undefined)?.olderThan) ?? ''} onChange={(n) => ctx.setDraft(n === '' ? undefined : { olderThan: Number(n) })} />
      {ctx.footer}
    </Stack>
  )
}

export function App() {
  const gridRef = useRef<SpreadsheetGridHandle<Ticket>>(null)
  const boxRef = useRef<HTMLDivElement>(null)
  const [pending, setPending] = useState<{ request: GridAgentConfirmRequest; resolve: (ok: boolean) => void } | null>(null)
  useEffect(() => { document.documentElement.classList.toggle('dark', dark) }, [])

  const close = async (ids: number[], signal?: AbortSignal) => {
    await closeTickets(ids, signal)
    gridRef.current?.refreshServerSide()
  }
  const columns = useMemo<GridColumn<Ticket>[]>(() => [
    { key: 'id', title: 'ID', width: 80, align: 'right' },
    { key: 'subject', title: 'Subject', width: 200 },
    { key: 'owner', title: 'Owner', width: 130, renderCell: ({ row }) => row.owner?.name ?? 'Unassigned', ai: { read: (row) => row.owner?.name ?? 'Unassigned' } },
    { key: 'priority', title: 'Priority', width: 120, renderCell: ({ row }) => <Badge color={['red', 'blue', 'gray'][row.priority - 1]}>{PRIORITY[row.priority]}</Badge>, ai: { read: (row) => PRIORITY[row.priority] } },
    {
      key: 'age', title: 'Age', width: 120, align: 'right', valueFormatter: ({ value }) => `${value} days`, filterType: 'custom', renderFilter: (ctx) => <AgeFilter ctx={ctx} />,
      filterValueFormatter: (value) => `over ${(value as { olderThan: number }).olderThan} days`,
      ai: { hint: 'days since opened', filter: { schema: olderThan } },
    },
    { key: 'closed', title: 'State', width: 130, renderCell: ({ row }) => row.closed ? 'Closed' : <button type="button" onClick={() => void close([row.id])}>Close ticket</button>, ai: { read: (row) => (row.closed ? 'Closed' : 'Open') } },
  ], [])
  const tools = useGridAgentTools<Ticket>({
    grid: gridRef, columns, name: 'tickets', localeText: { ...localeTextEn, ...gridAskLocaleTextEn }, readRows: true,
    confirm: (request) => new Promise((resolve) => setPending({ request, resolve })),
    actions: [{
      name: 'close', title: 'Close ticket', description: 'Close support tickets. The reporter gets an email', available: (row) => !row.closed || 'Already closed',
      run: ({ rows, signal }) => close(rows.map((r) => r.id), signal),
    }],
  })
  const answer = (ok: boolean) => { pending?.resolve(ok); setPending(null) }
  Object.assign(window, { __tools: tools, __queries: queries, __gaps: () => findAiGaps(boxRef.current!, tools) })
  return (
    <MantineProvider forceColorScheme={dark ? 'dark' : 'light'}>
      <main className="app">
        <h1>Tickets</h1>
        <div ref={boxRef}>
          <SpreadsheetGrid ref={gridRef} dataSource={dataSource} columns={columns} rowKeyGetter={(r) => r.id} height={420} theme="class" localeText={localeTextEn} enableColumnFilter readOnly />
        </div>
        <Modal opened={pending !== null} onClose={() => answer(false)} title="Confirm" transitionProps={{ duration: 0 }}>
          <Text data-summary>{pending?.request.summary}</Text>
          <ul data-rows>{(pending?.request.rows ?? []).map((r, i) => <li key={i}>{Object.values(r).join(' / ')}</li>)}</ul>
          <Group><Button onClick={() => answer(true)}>Run</Button><Button variant="default" onClick={() => answer(false)}>Cancel</Button></Group>
        </Modal>
      </main>
    </MantineProvider>
  )
}