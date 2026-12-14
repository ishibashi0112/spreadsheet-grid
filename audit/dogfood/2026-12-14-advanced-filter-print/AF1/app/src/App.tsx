import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ActionIcon,
  Badge,
  Button,
  Group,
  Menu,
  Modal,
  Select,
  Stack,
  Text,
  TextInput,
  Title,
  useComputedColorScheme,
  useMantineColorScheme,
} from '@mantine/core';
import {
  SpreadsheetGrid,
  restoreColumnsFromState,
  type GridColumn,
  type GridFilterState,
  type GridState,
  type GridStatePatch,
  type SpreadsheetGridHandle,
} from '@ishibashi0112/spreadsheet-grid';
import { fakeServer, type Sale } from './data';
import { columnGroups, defaultColumns } from './columns';
import { TargetsModalGrid } from './TargetsModalGrid';

type SavedView = { name: string; state: GridStatePatch };

const STATE_KEY = 'af1-grid-state';
const VIEWS_KEY = 'af1-saved-views';

declare global {
  interface Window {
    __af1: {
      grid: () => SpreadsheetGridHandle<Sale> | null;
      modalGrid: () => SpreadsheetGridHandle<unknown> | null;
      log: { type: string; payload: unknown; t: number }[];
      rows: () => Sale[];
      setColumns?: (c: GridColumn<Sale>[] | ((p: GridColumn<Sale>[]) => GridColumn<Sale>[])) => void;
    };
  }
}

const log = (type: string, payload: unknown) => {
  window.__af1.log.push({ type, payload: JSON.parse(JSON.stringify(payload ?? null)), t: performance.now() });
};

function loadSavedState(): GridState | undefined {
  try {
    const raw = localStorage.getItem(STATE_KEY);
    return raw ? (JSON.parse(raw) as GridState) : undefined;
  } catch {
    return undefined;
  }
}

function loadViews(): SavedView[] {
  try {
    return JSON.parse(localStorage.getItem(VIEWS_KEY) ?? '[]') as SavedView[];
  } catch {
    return [];
  }
}

const plain = typeof location !== 'undefined' && new URLSearchParams(location.search).has('plain');

export function App() {
  const gridRef = useRef<SpreadsheetGridHandle<Sale>>(null);
  const modalGridRef = useRef<SpreadsheetGridHandle<unknown>>(null);
  const [rows, setRows] = useState<Sale[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [initialState] = useState(loadSavedState);
  const [columns, setColumns] = useState<GridColumn<Sale>[]>(() => restoreColumnsFromState(defaultColumns, initialState));
  const [views, setViews] = useState<SavedView[]>(loadViews);
  const [viewName, setViewName] = useState('');
  const [selectedView, setSelectedView] = useState<string | null>(null);
  const [unsaved, setUnsaved] = useState(0);
  const [saveMessage, setSaveMessage] = useState('');
  const [printMessage, setPrintMessage] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const scheme = useComputedColorScheme('light');
  const { setColorScheme } = useMantineColorScheme();

  // テスト用に外から触れるように
  if (typeof window !== 'undefined' && !window.__af1) {
    window.__af1 = { grid: () => null, modalGrid: () => null, log: [], rows: () => [] };
  }
  useEffect(() => {
    window.__af1.grid = () => gridRef.current;
    window.__af1.modalGrid = () => modalGridRef.current;
    window.__af1.rows = () => rows;
    window.__af1.setColumns = setColumns;
  });

  useEffect(() => {
    let alive = true;
    fakeServer
      .fetchSales()
      .then((data) => {
        if (!alive) return;
        setRows(data);
        setLoading(false);
      })
      .catch((e: unknown) => {
        if (!alive) return;
        setLoadError(String(e));
        setLoading(false);
      });
    return () => {
      alive = false;
    };
  }, []);

  useEffect(() => {
    localStorage.setItem(VIEWS_KEY, JSON.stringify(views));
  }, [views]);

  const viewOptions = useMemo(() => views.map((v) => ({ value: v.name, label: v.name })), [views]);

  const saveCurrentView = () => {
    const state = gridRef.current?.getState();
    if (!state || !viewName.trim()) return;
    const view: SavedView = { name: viewName.trim(), state: { filters: state.filters, sort: state.sort } };
    setViews((prev) => [...prev.filter((v) => v.name !== view.name), view]);
    setSelectedView(view.name);
    setViewName('');
  };

  const applyView = (name: string | null) => {
    setSelectedView(name);
    const view = views.find((v) => v.name === name);
    if (view) gridRef.current?.applyState(view.state);
  };

  const save = async () => {
    const grid = gridRef.current;
    if (!grid) return;
    const changes = grid.getChanges();
    setSaveMessage('保存中…');
    try {
      await fakeServer.saveSales(changes.rows.map((c) => c.row));
      grid.markChangesSaved(changes);
      setSaveMessage(`${changes.rowCount} 行を保存しました`);
    } catch (e) {
      setSaveMessage(String(e));
    }
  };

  const doPrint = async (kind: 'all' | 'selection' | 'landscape') => {
    const grid = gridRef.current;
    if (!grid) return;
    const result =
      kind === 'all'
        ? await grid.print({ title: '売上明細' })
        : kind === 'selection'
          ? await grid.print({ title: '売上明細(選んだ範囲)', scope: 'selection' })
          : await grid.print({ title: '売上明細(今の絞り込み)', orientation: 'landscape' });
    log('print', result);
    setPrintMessage(`印刷: ${result.status} / ${result.rowCount} 行`);
    if (result.status === 'tooMany') setPrintMessage('行が多すぎます。絞り込んでから印刷してください');
  };

  return (
    <Stack p="md" gap="sm" h="100vh">
      <Group justify="space-between">
        <Title order={3}>売上の分析表</Title>
        <Group gap="xs">
          <Badge variant="light" data-testid="unsaved">未保存 {unsaved} 行</Badge>
          <Button size="xs" onClick={save} disabled={unsaved === 0} data-testid="save">
            保存
          </Button>
          <Text size="xs" data-testid="save-message">{saveMessage}</Text>
          <ActionIcon
            variant="default"
            aria-label="ダークモード切り替え"
            data-testid="dark"
            onClick={() => setColorScheme(scheme === 'dark' ? 'light' : 'dark')}
          >
            {scheme === 'dark' ? '☀' : '☾'}
          </ActionIcon>
        </Group>
      </Group>
      <Group gap="xs" align="end">
        <Select
          label="保存した絞り込み"
          placeholder="選んでください"
          data={viewOptions}
          value={selectedView}
          onChange={applyView}
          clearable
          w={220}
          size="xs"
          data-testid="views"
        />
        <TextInput
          label="今の絞り込みに名前を付けて保存"
          value={viewName}
          onChange={(e) => setViewName(e.currentTarget.value)}
          size="xs"
          w={220}
          data-testid="view-name"
        />
        <Button size="xs" variant="light" onClick={saveCurrentView} data-testid="save-view">
          保存
        </Button>
        <Button size="xs" variant="light" onClick={() => gridRef.current?.openAdvancedFilter()} data-testid="open-adv">
          詳細フィルター
        </Button>
        <Menu shadow="md" width={240}>
          <Menu.Target>
            <Button size="xs" data-testid="print-menu">印刷</Button>
          </Menu.Target>
          <Menu.Dropdown>
            <Menu.Item onClick={() => void doPrint('all')} data-testid="print-all">すべて</Menu.Item>
            <Menu.Item onClick={() => void doPrint('selection')} data-testid="print-selection">選んだ範囲</Menu.Item>
            <Menu.Item onClick={() => void doPrint('landscape')} data-testid="print-landscape">今の絞り込みを横向きで</Menu.Item>
          </Menu.Dropdown>
        </Menu>
        <Text size="xs" data-testid="print-message">{printMessage}</Text>
        <Button size="xs" variant="outline" onClick={() => setModalOpen(true)} data-testid="open-modal">
          担当別の目標
        </Button>
        <TextInput label="メモ(グリッドの外の入力欄)" size="xs" w={160} data-testid="outside-input" />
      </Group>
      {loadError ? <Text c="red">{loadError}</Text> : null}
      <div style={{ flex: 1, minHeight: 0 }}>
        <SpreadsheetGrid<Sale>
          ref={gridRef}
          rows={rows}
          onRowsChange={setRows}
          columns={columns}
          onColumnsChange={setColumns}
          columnGroups={columnGroups}
          rowKeyGetter={(row) => row.id}
          theme={scheme}
          loading={loading}
          height="100%"
          getRowHeight={(row) => (row.note.length > 12 ? 52 : undefined)}
          enableAdvancedFilter={!plain}
          enableGlobalFilter
          headerFilters
          showFilterChipBar
          totalRow
          trackChanges
          onChangesChange={(s) => setUnsaved(s.rowCount)}
          printShortcut={!plain}
          initialState={initialState}
          onStateChange={(state) => {
            log('state', state);
            localStorage.setItem(STATE_KEY, JSON.stringify(state));
          }}
          onFiltersChange={(filters: GridFilterState) => log('filters', filters)}
        />
      </div>
      <Modal opened={modalOpen} onClose={() => setModalOpen(false)} title="担当別の目標" size="xl" data-testid="modal">
        <TargetsModalGrid gridRef={modalGridRef} theme={scheme} />
      </Modal>
    </Stack>
  );
}
