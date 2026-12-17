import { useCallback, useEffect, useRef, useState } from 'react';
import { AppShell, Button, Group, Modal, ScrollArea, Text, Title, useMantineColorScheme } from '@mantine/core';
import type { GridCellNote, SpreadsheetGridHandle } from '@ishibashi0112/spreadsheet-grid';
import { generateLines, type OrderLine } from './data';
import { OrdersGrid, type ViewMode } from './OrdersGrid';

const initial = generateLines(3000);

export default function App() {
  const [rows, setRows] = useState<OrderLine[]>(initial);
  const [serverRows, setServerRows] = useState<OrderLine[]>(initial);
  const [notes, setNotes] = useState<GridCellNote[]>([
    { rowKey: 'L000002', columnKey: 'customer', text: '担当: 山本さん(電話のみ)' },
  ]);
  const [viewMode, setViewMode] = useState<ViewMode>('track');
  const [changedOnly, setChangedOnly] = useState(false);
  const [editMode, setEditMode] = useState<'row' | 'cell'>('row');
  const [modal, setModal] = useState(false);
  const [logs, setLogs] = useState<string[]>([]);
  const mainRef = useRef<SpreadsheetGridHandle<OrderLine>>(null);
  const modalRef = useRef<SpreadsheetGridHandle<OrderLine>>(null);
  const { toggleColorScheme } = useMantineColorScheme();

  const log = useCallback((msg: string) => {
    setLogs((prev) => [`${new Date().toLocaleTimeString()} ${msg}`, ...prev].slice(0, 50));
    (window as any).__logs = [...((window as any).__logs ?? []), msg];
  }, []);

  const rowsRef = useRef(rows);
  rowsRef.current = rows;
  const serverRef = useRef(serverRows);
  serverRef.current = serverRows;
  const notesRef = useRef(notes);
  notesRef.current = notes;
  useEffect(() => {
    (window as any).__app = {
      main: () => mainRef.current,
      modal: () => modalRef.current,
      rows: () => rowsRef.current,
      serverRows: () => serverRef.current,
      notes: () => notesRef.current,
      setViewMode,
      setChangedOnly,
      setEditMode,
      setModal,
    };
  }, []);

  const shared = {
    rows,
    setRows,
    serverRows,
    setServerRows,
    notes,
    setNotes,
    viewMode,
    setViewMode,
    changedOnly,
    setChangedOnly,
    editMode,
    setEditMode,
    log,
  };

  return (
    <AppShell header={{ height: 48 }} padding="sm">
      <AppShell.Header>
        <Group h="100%" px="md" justify="space-between">
          <Title order={4}>受注の入力と承認</Title>
          <Group gap="xs">
            <Button size="xs" variant="light" onClick={() => setModal(true)} data-testid="open-modal">
              大きな画面で開く
            </Button>
            <Button size="xs" variant="subtle" onClick={() => toggleColorScheme()}>
              ライト / ダーク
            </Button>
          </Group>
        </Group>
      </AppShell.Header>
      <AppShell.Main>
        <OrdersGrid id="main" gridRef={mainRef} {...shared} />
        <ScrollArea h={120} mt="xs">
          {logs.map((l, i) => (
            <Text key={i} size="xs" data-testid="log-line">
              {l}
            </Text>
          ))}
        </ScrollArea>
      </AppShell.Main>
      <Modal opened={modal} onClose={() => setModal(false)} title="受注明細(大きな画面)" size="95%" data-testid="modal">
        <OrdersGrid id="modal" gridRef={modalRef} {...shared} height={560} />
      </Modal>
    </AppShell>
  );
}
