import { useState } from 'react'
import { ActionIcon, Button, Group, Tabs, Title, useComputedColorScheme, useMantineColorScheme } from '@mantine/core'
import { SpreadsheetGrid } from '@ishibashi0112/spreadsheet-grid'
import { SpreadsheetGrid as LazyGrid } from '@ishibashi0112/spreadsheet-grid/lazy'
import { StockTable } from './StockTable'
import { ModalTable } from './ModalTable'

export function App() {
  const scheme = useComputedColorScheme('light')
  const { setColorScheme } = useMantineColorScheme()
  const [extra, setExtra] = useState(false)
  return (
    <div className="app">
      <Group px="xs" py={4} justify="space-between" wrap="nowrap">
        <Title order={5}>棚卸し 12 月</Title>
        <Group gap="xs" wrap="nowrap">
          <Button size="xs" variant="subtle" onClick={() => setExtra(true)}>
            棚の外
          </Button>
          <ActionIcon variant="default" aria-label="明るさ" onClick={() => setColorScheme(scheme === 'dark' ? 'light' : 'dark')}>
            {scheme === 'dark' ? '☀' : '☾'}
          </ActionIcon>
        </Group>
      </Group>
      <Tabs defaultValue="east" className="tabs" keepMounted={false}>
        <Tabs.List grow>
          <Tabs.Tab value="east">東倉庫</Tabs.Tab>
          <Tabs.Tab value="west">西倉庫</Tabs.Tab>
        </Tabs.List>
        <Tabs.Panel value="east" className="panel">
          <StockTable name="east" Grid={SpreadsheetGrid} prefix="E" />
        </Tabs.Panel>
        <Tabs.Panel value="west" className="panel">
          <StockTable name="west" Grid={LazyGrid} prefix="W" />
        </Tabs.Panel>
      </Tabs>
      <ModalTable opened={extra} onClose={() => setExtra(false)} />
    </div>
  )
}
