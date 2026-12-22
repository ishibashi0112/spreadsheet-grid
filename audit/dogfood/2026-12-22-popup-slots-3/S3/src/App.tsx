import { useEffect, useState } from 'react'
import { Button, Group, Loader, MantineProvider, MultiSelect, RangeSlider, Stack, Text } from '@mantine/core'
import { DatePickerInput } from '@mantine/dates'
import { SpreadsheetGrid, type GridColumn, type GridFilterContext } from '@ishibashi0112/spreadsheet-grid/lazy'
import { localeTextEn } from '@ishibashi0112/spreadsheet-grid/locales/en'
import { dataSource, loadOwners, type Ticket } from './data'

const dark = new URLSearchParams(location.search).has('dark')

// Owner: Mantine MultiSelect. Its list opens under <body> (a list inside the panel is cut off by the panel's frame).
function OwnerFilter({ ctx }: { ctx: GridFilterContext }) {
  const options = ctx.options
  if (options?.status === 'error')
    return (
      <Group w={260} data-app-filter="owner">
        <Text size="sm">Could not load the owners.</Text>
        <Button size="xs" onClick={options.retry} data-app-retry>Retry</Button>
      </Group>
    )
  if (options?.status !== 'ready') return <Loader size="sm" data-app-loading />
  return (
    <Stack w={280} gap="xs" data-app-filter="owner">
      <MultiSelect
        label="Owner"
        data={options.items.map((o) => ({ value: o.value, label: o.label }))}
        value={(ctx.draft ?? []) as string[]}
        onChange={(next) => ctx.setDraft(next)}
        comboboxProps={{ zIndex: 1100, attributes: { dropdown: { 'data-ssg-filter-keep-open': '' } } }}
        searchable
      />
      {ctx.footer}
    </Stack>
  )
}

function HoursFilter({ ctx }: { ctx: GridFilterContext }) {
  const value = (ctx.draft ?? [0, 100]) as [number, number]
  return (
    <Stack w={260} gap="md" data-app-filter="hours">
      <Text size="sm" fw={600}>{ctx.title}: {value[0]} to {value[1]}</Text>
      <RangeSlider value={value} onChange={ctx.setDraft} onChangeEnd={(next) => ctx.apply(next)} minRange={0} thumbFromLabel="From" thumbToLabel="To" />
      <Button size="xs" variant="light" onClick={() => { ctx.clear(); ctx.close() }} data-app-clear>{ctx.texts.clear}</Button>
    </Stack>
  )
}

// Opened: Mantine DatePickerInput with the calendar under <body>, marked with data-ssg-filter-keep-open.
function OpenedFilter({ ctx }: { ctx: GridFilterContext }) {
  const [range, setRange] = useState<[string | null, string | null]>(() => (ctx.value ?? [null, null]) as [string | null, string | null])
  return (
    <Stack w={280} gap="xs" data-app-filter="opened">
      <DatePickerInput
        type="range"
        label="Opened between"
        value={range}
        defaultDate="2026-03-01"
        onChange={(next) => {
          setRange(next)
          if (next[0] && next[1]) ctx.apply(next)
        }}
        popoverProps={{ zIndex: 1100, attributes: { dropdown: { 'data-ssg-filter-keep-open': '' } } }}
      />
      <Button size="xs" onClick={() => ctx.close()} data-app-close>{ctx.texts.close}</Button>
    </Stack>
  )
}

const columns: GridColumn<Ticket>[] = [
  { key: 'id', title: 'ID', width: 80, align: 'right' },
  { key: 'subject', title: 'Subject', width: 220 },
  {
    key: 'owner', title: 'Owner', width: 160, filterType: 'custom', collectFilterOptions: true,
    filterValueFormatter: (value) => (value as string[]).join(', '),
    renderFilter: (ctx) => <OwnerFilter ctx={ctx} />,
  },
  {
    key: 'hours', title: 'Hours', width: 140, align: 'right', filterType: 'custom',
    filterValueFormatter: (value) => (value as number[]).join(' to '),
    renderFilter: (ctx) => <HoursFilter ctx={ctx} />,
  },
  {
    key: 'opened', title: 'Opened', width: 200, filterType: 'custom',
    filterValueFormatter: (value) => (value as string[]).join(' to '),
    renderFilter: (ctx) => <OpenedFilter ctx={ctx} />,
  },
]

export function App() {
  useEffect(() => { document.documentElement.classList.toggle('dark', dark) }, [])
  return (
    <MantineProvider forceColorScheme={dark ? 'dark' : 'light'}>
      <main className="app">
        <h1>Tickets</h1>
        <SpreadsheetGrid
          dataSource={dataSource}
          columns={columns}
          rowKeyGetter={(row) => row.id}
          height={460}
          theme="class"
          localeText={localeTextEn}
          headerFilters
          enableColumnFilter
          getFilterOptions={loadOwners}
          readOnly
        />
      </main>
    </MantineProvider>
  )
}