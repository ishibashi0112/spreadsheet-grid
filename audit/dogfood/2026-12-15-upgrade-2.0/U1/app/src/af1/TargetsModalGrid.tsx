import { useState, type RefObject } from 'react';
import { Button, Group, Text } from '@mantine/core';
import { SpreadsheetGrid, type GridColumn, type SpreadsheetGridHandle } from '@ishibashi0112/spreadsheet-grid';
import { REGIONS, REPS } from './data';

type Target = { id: string; rep: string; region: string; target: number; actual: number; due: string };

const initial: Target[] = REPS.map((rep, i) => ({
  id: `T-${i + 1}`,
  rep,
  region: REGIONS[i % REGIONS.length]!,
  target: 5_000_000 + (i % 5) * 1_000_000,
  actual: 3_000_000 + ((i * 7919) % 4_000_000),
  due: `2026-0${(i % 9) + 1}-${String(10 + i).padStart(2, '0')}`,
}));

const columns: GridColumn<Target>[] = [
  { key: 'rep', title: '担当', width: 140, filterType: 'text' },
  { key: 'region', title: '地域', width: 100, filterType: 'select', editor: { type: 'select', options: REGIONS.map((v) => ({ value: v, label: v })) } },
  { key: 'target', title: '目標', width: 130, align: 'right', filterType: 'number', editor: { type: 'number' }, aggFunc: 'sum' },
  { key: 'actual', title: '実績', width: 130, align: 'right', filterType: 'number', editor: { type: 'number' }, aggFunc: 'sum' },
  { key: 'due', title: '期限', width: 130, filterType: 'dateSet', editor: { type: 'date' } },
];

export function TargetsModalGrid({
  gridRef,
  theme,
}: {
  gridRef: RefObject<SpreadsheetGridHandle<object> | null>;
  theme: 'light' | 'dark';
}) {
  const [rows, setRows] = useState(initial);
  const [msg, setMsg] = useState('');
  const ref = gridRef as unknown as RefObject<SpreadsheetGridHandle<Target> | null>;
  return (
    <div>
      <Group gap="xs" mb="xs">
        <Button size="xs" variant="light" onClick={() => ref.current?.openAdvancedFilter()} data-testid="modal-adv">
          詳細フィルター
        </Button>
        <Button
          size="xs"
          onClick={async () => {
            const r = await ref.current?.print({ title: '担当別の目標' });
            setMsg(`印刷: ${r?.status}`);
          }}
          data-testid="modal-print"
        >
          印刷
        </Button>
        <Text size="xs" data-testid="modal-msg">{msg}</Text>
      </Group>
      <SpreadsheetGrid<Target>
        ref={ref}
        rows={rows}
        onRowsChange={setRows}
        columns={columns}
        rowKeyGetter={(r) => r.id}
        theme={theme}
        height={320}
        enableAdvancedFilter
        showFilterChipBar
        totalRow
        printShortcut
        enableContextMenu="standard"
      />
    </div>
  );
}
